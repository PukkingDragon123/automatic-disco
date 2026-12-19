// HUD v8 · THE COMMAND CLUSTER (top left; replaces the sol dial, the floating time glyphs, the gauges and the separate
// status box). ONE housing in the HUD's frame language (frame8.ts): the settlement's name on its nameplate and three
// status lamps in the hood; the run's own PLANET turning live in a glass well (globe8.ts: one turn per sol, the sun
// fixed, so its terminator is the clock; the settlement's pin pulses on it); beside it the sol and the hour in clean
// type, the part of the day and the speed, and the TIME KEYS (pause, 1x, 2x, 3x) as real push keys with lamps; under
// them six VITAL TILES in sunk wells (power, oxygen, food, hull, morale, crew): icon, name, value with its unit, and the
// trend as an arrow and a rate (kW, % per min, meals per min). A failing vital lights its tile amber or red, throbs and
// shows the collapse countdown. Every tile and key has a tooltip with the real numbers. One status line says what
// matters most. The ALERT STACK hangs under it (newest first, three at most, click to look there).
// References: Frostpunk 2's top-left status column, Anno 1800's resource deltas with arrows, Against the Storm's
// clock-with-speed unit, Surviving Mars' resource overview tiles; Limbophobia's machine panels for the housing.
import { clockTrain, type ClockTrain } from './mach2';
import { v1Ready, v1Gear } from '../kit/v1parts';
import type { Game } from '../../game/game';
import { uiSfx } from '../kit/sound';
import { shake, pop, Counter } from '../kit/juice';
import { installKitStyle } from '../kit/style';
import { paintHudIcon, hudIcon } from './icons3d';
import { bindTip, pkey, status as kStatus, type PKey, type Status, type TipContent, type StatusKind } from '../kit/panel';
import { frame8, deltaArrow, setArrow, installFrame8CSS, vhz, type Frame8 } from './frame8';
import { Globe8 } from './globe8';
import { makePlanet, type Planet } from '../../world/planet';
import { empireHost } from '../../empire/host';
import { CiPanel } from './ciPanel';

type G = Game & Record<string, any>;
// a rate in a vitals tile: one decimal below 10, whole numbers above (the tiles are 196 px: value, unit and delta must fit)
const r1 = (x: number) => (Math.abs(x) < 9.95 ? x.toFixed(1) : String(Math.round(x)));
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const part = (h: number) => (h >= 5 && h < 7 ? 'DAWN' : h >= 7 && h < 12 ? 'MORNING' : h >= 12 && h < 17 ? 'AFTERNOON' : h >= 17 && h < 20 ? 'DUSK' : 'NIGHT');
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const GLOBE = 84, KEY_W = 44, KEY_H = 30;

type VitalK = 'power' | 'oxygen' | 'food' | 'hull' | 'morale' | 'crew';
/** colony/vitals.ts podView(): what the pod AI watches when no one aboard eats or breathes (V9) */
interface PodView { gen: number; draw: number; net: number; battery: number; batteryCap: number; charge: number; hull: number; stores: { fill: number; items: number; boxes: number; kinds: number }; beasts: { n: number; content: number; fed?: number; hungry?: number; starving?: number; fodder?: number; health?: number } | null; teo?: { well: number; o2: number | null; coughs: number; storm: boolean; state: string } | null; crew: boolean }
interface Tile { k: VitalK; el: HTMLDivElement; ic: HTMLCanvasElement; val: Counter; unit: HTMLSpanElement; arrow: HTMLImageElement; delta: HTMLSpanElement; lvl: string; icKey: string }
const TILE: Record<VitalK, [string, string, string]> = {
  power: ['POWER', 'battery', 'kWh'], oxygen: ['OXYGEN', 'o2', '%'], food: ['MEALS', 'meal', ''],
  hull: ['HULL', 'pod', '%'], morale: ['MORALE', 'badge', '%'], crew: ['CREW', 'worker', ''],
};
/** a short rolling history of raw values, sampled on the sim clock (so a paused game shows no trend) */
class Trend {
  private s: [number, number][] = [];
  push(t: number, v: number) { const l = this.s[this.s.length - 1]; if (l && t - l[0] < 2) return; this.s.push([t, v]); while (this.s.length > 20) this.s.shift(); }
  /** change per minute over the last ~30 s of sim time */
  perMin(): number { if (this.s.length < 3) return 0; const a = this.s[Math.max(0, this.s.length - 16)], b = this.s[this.s.length - 1]; const dt = b[0] - a[0]; return dt > 1 ? ((b[1] - a[1]) / dt) * 60 : 0; }
}

/** polish 5: each corner's indicator lamps */
const IND = new WeakMap<object, HTMLElement>();
export class Corner {
  readonly el: HTMLDivElement;
  private box: HTMLDivElement; private fr: Frame8 | null = null;
  private globe: Globe8 | null = null; private globeKey = ''; private gWell: HTMLDivElement;
  private sol: HTMLSpanElement; private hour: HTMLSpanElement; private sub: HTMLDivElement;
  private keys: { k: 'pause' | 'x1' | 'x2' | 'x3'; b: PKey; on: boolean }[] = [];
  private tiles = new Map<VitalK, Tile>();
  private st: Status; private alerts: HTMLDivElement; private alertKey = '';
  private trends: Record<string, Trend> = { power: new Trend(), oxygen: new Trend(), food: new Trend(), hull: new Trend(), morale: new Trend(), rogue: new Trend() };
  private acc = 0; private t = 0; private lampsK = ''; private redrawN = 0;
  /** the clock's drive gear beside the time keys: it turns at the game's speed and stands still while paused */
  private gear: HTMLCanvasElement; private gearT = 0; private gearS = -1;
  /** the same, as the Blender-made gear train behind its slot window (the canvas stays as the fallback) */
  private clock: ClockTrain;
  /** the Colony Index panel under the housing (shown once the index opens) */
  private ci: CiPanel;
  constructor(readonly g: G) {
    installKitStyle(); installFrame8CSS(); injectCornerCSS();
    const el = this.el = document.createElement('div'); el.className = 'h7-corner c8';
    const box = this.box = document.createElement('div'); box.className = 'c8-box';
    // ---- the planet and the clock
    const top = document.createElement('div'); top.className = 'c8-top';
    this.gWell = document.createElement('div'); this.gWell.className = 'c8-globe'; this.gWell.dataset.w8 = 'glass';
    const clk = document.createElement('div'); clk.className = 'c8-clk';
    const tl = document.createElement('div'); tl.className = 'c8-tl';
    this.sol = document.createElement('span'); this.sol.className = 'k7-t32 c8-sol'; this.sol.textContent = 'SOL 1';
    this.hour = document.createElement('span'); this.hour.className = 'k7-t32 c8-hour'; this.hour.textContent = '06:00';
    tl.append(this.sol, this.hour);
    this.sub = document.createElement('div'); this.sub.className = 'k8-cap c8-sub'; this.sub.textContent = 'MORNING · 1x';
    const keys = document.createElement('div'); keys.className = 'c8-keys';
    const KEYDESC: Record<string, [string, string, string]> = { pause: ['PAUSE', 'Stop the clock. Orders can still be given while paused.', 'SPACE'], x1: ['NORMAL SPEED', 'Run the settlement at 1x.', '1'], x2: ['FAST', 'Run the settlement at 2x.', '2'], x3: ['FASTEST', 'Run the settlement at 3x.', '3'] };
    for (const k of ['pause', 'x1', 'x2', 'x3'] as const) {
      const ic = hudIcon(k, 16, '', 'c8-kic');
      const b = pkey('', () => this.speed(k), { w: KEY_W, h: KEY_H, tone: 'cream', lamp: 'amber', sound: 'switch', icon: ic });
      b.setAttribute('aria-label', KEYDESC[k][0]);
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      bindTip(b, () => ({ title: KEYDESC[k][0], desc: KEYDESC[k][1], status: this.keys.find((x) => x.k === k)?.on ? ['Running now', 'ok'] : undefined, hint: [[KEYDESC[k][2], k === 'pause' ? 'pause / resume' : 'this speed']] }));
      keys.append(b); this.keys.push({ k, b, on: false });
    }
    this.gear = document.createElement('canvas'); this.gear.className = 'c8-gear'; this.gear.width = this.gear.height = 16; keys.append(this.gear);
    this.clock = clockTrain(keys); this.gear.after(this.clock.el);
    { const ind = document.createElement('span'); ind.className = 'c8-ind'; for (let i = 0; i < 3; i++) ind.append(document.createElement('i')); keys.append(ind); IND.set(this, ind); }
    void v1Ready().then(() => this.drawGear(0));
    clk.append(tl, this.sub, keys);
    top.append(this.gWell, clk);
    // ---- the vitals
    const grid = document.createElement('div'); grid.className = 'c8-grid';
    for (const k of ['power', 'oxygen', 'food', 'hull', 'morale', 'crew'] as VitalK[]) {
      const t = document.createElement('div'); t.className = 'c8-tile'; t.dataset.w8 = 'well'; t.dataset.v = k;
      const ic = hudIcon(TILE[k][1], 26, k === 'power' ? '4|ok|false' : k === 'oxygen' ? '9|ok' : '', 'c8-tic');
      const lab = document.createElement('span'); lab.className = 'k8-label c8-lab'; lab.textContent = TILE[k][0];
      const arrow = deltaArrow(0); arrow.classList.add('c8-arw');
      const vw = document.createElement('span'); vw.className = 'c8-val';
      const val = new Counter(vw, { size: 16, sound: false });
      const unit = document.createElement('span'); unit.className = 'k8-unit'; unit.textContent = TILE[k][2]; vw.append(unit);
      const delta = document.createElement('span'); delta.className = 'k8-cap c8-dl'; delta.textContent = '';
      // a thin lit gauge along the well's floor: how full (battery, tank, larder, hull, morale)
      const bar = document.createElement('i'); bar.className = 'c8-bar'; if (k === 'crew') bar.style.display = 'none';
      t.append(ic, lab, arrow, vw, delta, bar);
      // polish 4: a quick action on every tile (the feel layer gives it the lift, the thock and the relay click):
      // BEASTS opens the pens, STORES the hold, the rest swing the camera to the pod they read
      t.addEventListener('click', (ev) => { ev.stopPropagation(); this.quick(k); });
      grid.append(t);
      const tile: Tile = { k, el: t, ic, val, unit, arrow, delta, lvl: 'ok', icKey: '' };
      this.tiles.set(k, tile);
      bindTip(t, () => this.tip(k));
    }
    this.st = kStatus('Waking up...', 'info'); this.st.el.classList.add('c8-st');
    box.append(top, grid, this.st.el);
    this.alerts = document.createElement('div'); this.alerts.className = 'c8-alerts';
    this.ci = new CiPanel(g);
    el.append(box, this.ci.el, this.alerts);
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    const name = String(g.regionName ?? 'SETTLEMENT').toUpperCase();
    // the housing once the layout has settled (it measures its wells from the DOM)
    requestAnimationFrame(() => { this.fr = frame8(box, { tone: 'gun', plate: name, lamps: ['green', 'amber', 'red'], seed: 23, glands: 1, stencil: 'UNAA CP-07' }); });
    this.globeInit();
  }
  /** the run's planet and the settlement's place on it (the empire knows; QA stand-ins make one from the seed) */
  private globeInit() {
    if (this.globe) return;
    const gl = new Globe8(GLOBE);
    if (!gl.ok) { gl.dispose(); this.gWell.classList.add('c8-noglobe'); this.gWell.append(hudIcon('globe', 64)); return; }
    this.globe = gl; this.gWell.append(gl.cv);
    bindTip(this.gWell, () => {
      const p = this.planet(), h = this.home(p), R = p?.regions[h];
      const e = this.g.empire, n = e?.d?.settlements?.length ?? 1;
      return { title: R ? R.name.toUpperCase() : 'THE PLANET', sub: 'THE WORLD TURNS ONCE A SOL', desc: 'Your settlement is the amber pin; the sun stands to the left, so the lit side is day. Other settlements of the empire are the cream pins.', rows: [['Local time', this.hour.textContent ?? ''], ['Settlements', n], ['Regions', p?.regions.length ?? 0]], status: [this.globe?.homeVisible() ? 'The settlement faces you now.' : 'The settlement is on the far side (night).', 'info'], hint: [['O', 'empire overview'], ['M', 'survey map']] };
    });
    this.gWell.addEventListener('click', (e) => { e.stopPropagation(); const s = this.g.empireScreen; if (s?.open) { uiSfx('open', 0.5); const r = this.gWell.getBoundingClientRect(); s.open({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); } });
  }
  private planet(): Planet | null {
    const e = this.g.empire as { planet?: Planet } | undefined;
    if (e?.planet) return e.planet;
    try { return empireHost()?.planet() ?? (this.g.run?.seed !== undefined ? makePlanet(this.g.run.seed) : null); } catch { return null; }
  }
  private home(p: Planet | null): number {
    if (!p) return -1;
    const live = (this.g.empire as { liveS?(): { region: number } | null } | undefined)?.liveS?.();
    if (live && p.regions[live.region]) return live.region;
    const seed = this.g.opts?.seed; const i = p.regions.findIndex((r) => r.seed === seed);
    return i >= 0 ? i : Math.max(0, p.regions.findIndex((r) => r.biome === this.g.opts?.biome));
  }
  private speed(k: 'pause' | 'x1' | 'x2' | 'x3') {
    const c = this.g.colony;
    if (k === 'pause') { if (c) c.togglePause(); else this.g.paused = !this.g.paused; }
    else { const n = Number(k.slice(1)); if (c) c.setSpeed(n); else { this.g.speed = n; this.g.paused = false; } }
    this.acc = 0;
  }
  dispose() { this.globe?.dispose(); this.globe = null; this.fr?.dispose(); this.ci.dispose(); }
  // ------------------------------------------------------------------ tooltips with the real numbers
  private tip(k: VitalK): TipContent {
    const v = this.g.colony?.vitals; if (!v) return { title: TILE[k][0], desc: 'No settlement vitals yet.' };
    const net = v.gen - v.draw, lv = (x: string): [string, StatusKind] => [x === 'crit' ? 'Failing' : x === 'warn' ? 'Low' : 'Holding', x === 'crit' ? 'bad' : x === 'warn' ? 'warn' : 'ok'];
    const tm = (v.timers ?? {}) as Record<string, number | null | undefined>;
    const pod = this.podTip(k); if (pod) return pod;
    switch (k) {
      case 'power': return { title: 'POWER', sub: 'THE POD BATTERY AND THE GRID', desc: 'Generators charge the battery; every machine, lamp and scrubber draws from it. At zero the settlement browns out.', rows: [['Battery', `${Math.round(v.battery)} / ${v.batteryCap}`, 'kWh'], ['Generation', v.gen.toFixed(1), 'kW'], ['Draw', v.draw.toFixed(1), 'kW'], ['Net', `${net >= 0 ? '+' : ''}${net.toFixed(1)}`, 'kW']], status: tm.power != null ? [`Blackout in ${mmss(tm.power)}`, 'bad'] : lv(v.levels.power) };
      case 'oxygen': return { title: 'OXYGEN', sub: 'THE POD TANK', desc: 'Scrubbers refill the tank while they have power; the crew breathe it down.', rows: [['Tank', Math.round(v.o2), '%'], ['Trend', this.rate('oxygen', 1), '% / min']], status: tm.oxygen != null ? [`${mmss(tm.oxygen)} of air left`, 'bad'] : lv(v.levels.oxygen) };
      case 'food': return { title: 'FOOD', sub: 'RATIONS AND STORES', desc: 'Meals in the pod locker plus food in the stores. Each person eats on a schedule.', rows: [['Meals', ok(v.food) ? Math.floor(v.food) : '-'], ['Rations (locker)', Math.floor(v.rations ?? 0), 'meals'], ['Trend', this.rate('food', 1), 'meals / min']], status: tm.food != null ? [`Starving in ${mmss(tm.food)}`, 'bad'] : lv(v.levels.food) };
      case 'hull': return { title: 'POD HULL', sub: 'INTEGRITY', desc: 'Damage from attacks, storms and breakage. Weld it back with the welder.', rows: [['Integrity', Math.round(clamp01(v.integrity) * 100), '%'], ['Trend', this.rate('hull', 100), '% / min']], status: lv(v.levels.integrity) };
      case 'morale': return { title: 'MORALE', sub: 'HOW THE CREW HOLDS UP', desc: 'Food, air, power, rest, light at night and the pod\'s comfort lift it; hunger, wounds and losses drag it down. Low morale slows work.', rows: [['Morale', Math.round(v.morale), '%'], ['Trend', this.rate('morale', 1), '% / min']], status: lv(v.levels.morale) };
      case 'crew': { const c = this.g.colony, t = (c?.teammates ?? []).filter((x: { alive: boolean }) => x.alive), w = c?.workers?.() ?? []; return { title: 'CREW', sub: 'PEOPLE AND WORKERS', desc: 'Your teammates and the workers in the settlement.', rows: [['Teammates', t.length], ['Workers', w.length], ['Health', Math.round(clamp01(v.health) * 100), '%']], status: lv(v.levels.health) }; }
    }
  }
  private rate(k: string, mul: number) { const r = this.trends[k]?.perMin() ?? 0; return `${r >= 0 ? '+' : ''}${(r * mul).toFixed(Math.abs(r * mul) < 10 ? 1 : 0)}`; }
  // ------------------------------------------------------------------ live
  /** a vitals tile's quick action */
  private quick(k: VitalK) {
    const g = this.g as unknown as { dock?: { open?(id: string): void }; colony?: { pod?: { x: number; z: number } }; cam?: { lookAt?(x: number, z: number): void } };
    if (k === 'crew' && g.dock?.open) { g.dock.open('beasts'); return; }
    if (k === 'food') { const c = document.querySelector<HTMLElement>('.h7-crate'); if (c) { c.click(); return; } }
    const p = g.colony?.pod; if (p) { g.cam?.lookAt?.(p.x, p.z); uiSfx('select', 0.45); }
  }
  private setTile(k: VitalK, value: number, o: { lvl?: string; dir?: number; good?: boolean; delta?: string; icon?: string; fmt?: (n: number) => string; fill?: number }) {
    const t = this.tiles.get(k)!;
    if (o.fill !== undefined) t.el.style.setProperty('--k', String(clamp01(o.fill)));
    t.val.set(Math.round(value));
    const lvl = o.lvl ?? 'ok';
    if (lvl !== t.lvl) {
      const worse = (lvl === 'crit') || (lvl === 'warn' && t.lvl === 'ok');
      t.lvl = lvl; t.el.classList.toggle('warn', lvl === 'warn'); t.el.classList.toggle('crit', lvl === 'crit');
      if (worse) { shake(t.el, 4); uiSfx(lvl === 'crit' ? 'error' : 'bong', 0.45); } else pop(t.el, 0.4);
    }
    setArrow(t.arrow, o.dir ?? 0, o.good ?? (o.dir ?? 0) >= 0);
    const d = o.delta ?? ''; if (t.delta.textContent !== d) t.delta.textContent = d;
    t.delta.classList.toggle('k8-good', (o.dir ?? 0) !== 0 && !!o.good && lvl === 'ok'); t.delta.classList.toggle('k8-bad', lvl === 'crit' || ((o.dir ?? 0) < 0 && o.good === false));
    if (o.icon && o.icon !== t.icKey) { t.icKey = o.icon; const [n, s] = o.icon.split('#'); paintHudIcon(t.ic, n, 26, s ?? ''); }
  }
  /** polish 5: three alien indicator lamps by the clock, blinking in patterns read from real state: POWER (lime steady
   *  while the grid holds, amber slow blink on a warning, ember fast blink when critical), ALERTS (ember, one blink per
   *  alert up to three, then a pause; dark when none) and NEW (a violet pulse while a dock bay has an unseen unlock) */
  private blink() {
    const el = IND.get(this); if (!el) return;
    const pw = this.tiles.get('power' as VitalK)?.lvl ?? 'ok', n = Math.min(3, this.alerts.children.length);
    const nw = !!document.querySelector('.h7-dock .d8-bay.al-new');
    const key = `${pw}|${n}|${nw}`; if (el.dataset.s === key) return; el.dataset.s = key;
    const [p, a, v] = Array.from(el.children) as HTMLElement[];
    p.className = 'al-l ' + (pw === 'crit' ? 'ember b-fast' : pw === 'warn' ? 'amber b-slow' : 'lime');
    a.className = 'al-l ' + (n ? `ember b-n${n}` : 'off');
    v.className = 'al-l ' + (nw ? 'violet b-pulse' : 'off');
    p.title = 'POWER'; a.title = 'ALERTS'; v.title = 'NEW';
  }
  private drawGear(step: number) {
    const c = this.gear.getContext('2d'); if (!c) return;
    c.clearRect(0, 0, 16, 16); v1Gear(c, 8, 8, step);
    this.clock?.step(step);
  }
  update(dt: number) {
    this.ci.update(dt);
    if (!this.g.paused) { this.gearT += dt * (this.g.speed ?? 1) * 6; const s = Math.floor(this.gearT); if (s !== this.gearS) { this.gearS = s; this.drawGear(s); } }
    this.blink();
    this.t += dt; this.acc -= dt;
    if (this.acc > 0) return; this.acc = 0.2;
    const g = this.g, c = g.colony;
    // time keys
    // (redrawn now and then too: a key strip drawn during a context hiccup comes back)
    const redraw = (this.redrawN = (this.redrawN + 1) % 10) === 0;
    this.keys.forEach((k, i) => { const on = i === 0 ? !!g.paused : !g.paused && (g.speed ?? 1) === i; if (on !== k.on || redraw) { k.on = on; k.b.setOn(on); } });
    // the clock and the planet
    const day = g.world?.day ?? 0.3, h24 = ((day + 0.25) % 1) * 24, hh = Math.floor(h24), mm = Math.floor((h24 % 1) * 60);
    const sol = `SOL ${c?.sol ?? 1}`, hr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    if (this.sol.textContent !== sol) this.sol.textContent = sol;
    if (this.hour.textContent !== hr) this.hour.textContent = hr;
    const sub = `${part(h24)} · ${g.paused ? 'PAUSED' : `SPEED ${g.speed ?? 1}x`}`;
    if (this.sub.textContent !== sub) { this.sub.textContent = sub; this.sub.classList.toggle('k8-warn', !!g.paused); }
    if (this.globe) {
      const p = this.planet(), home = this.home(p), others = ((g.empire as { d?: { settlements?: { region: number }[] } } | undefined)?.d?.settlements ?? []).map((s) => s.region);
      const key = `${p?.seed}|${home}|${others.join(',')}`;
      if (p && key !== this.globeKey) { this.globeKey = key; this.globe.setWorld(p, home, others); }
      this.globe.setTime(day);
    }
    const v = c?.vitals;
    if (!v) { this.st.set('No settlement vitals yet.', 'info'); return; }
    // trends on the sim clock
    const now = g.world?.time ?? this.t;
    this.trends.power.push(now, v.battery); this.trends.oxygen.push(now, v.o2); if (ok(v.food)) this.trends.food.push(now, v.food);
    if (ok(v.integrity)) this.trends.hull.push(now, v.integrity); if (ok(v.morale)) this.trends.morale.push(now, v.morale);
    const dir = (r: number, eps: number) => (r > eps ? 1 : r < -eps ? -1 : 0);
    const L = v.levels, tm = (v.timers ?? {}) as Record<string, number | null | undefined>;
    const net = v.gen - v.draw;
    if (this.podTiles()) { this.drawAlerts(); return; }
    this.setTile('power', v.battery, { fill: v.battery / v.batteryCap, lvl: L.power, dir: dir(net, 0.05), good: net >= 0, delta: tm.power != null ? mmss(tm.power) : `${net >= 0 ? '+' : ''}${r1(net)} kW`, icon: `battery#${Math.round(clamp01(v.battery / v.batteryCap) * 5)}|${L.power}|${L.power === 'crit' && Math.floor(this.t * 3) % 2 === 0}` });
    const o2r = this.trends.oxygen.perMin();
    const perMin = (r: number) => (Math.abs(r) < 0.05 ? 'steady' : `${r >= 0 ? '+' : ''}${r1(r)}/min`);
    this.setTile('oxygen', v.o2, { fill: v.o2 / 100, lvl: L.oxygen, dir: dir(o2r, 0.05), good: o2r >= 0, delta: tm.oxygen != null ? mmss(tm.oxygen) : perMin(o2r), icon: `o2#${Math.round(clamp01(v.o2 / 100) * 12)}|${L.oxygen}` });
    const fr = this.trends.food.perMin();
    this.setTile('food', ok(v.food) ? Math.floor(v.food) : 0, { fill: ok(v.food) ? v.food / 40 : 0, lvl: L.food, dir: dir(fr, 0.05), good: fr >= 0, delta: tm.food != null ? mmss(tm.food) : perMin(fr) });
    const hr2 = this.trends.hull.perMin() * 100;
    this.setTile('hull', ok(v.integrity) ? clamp01(v.integrity) * 100 : 0, { fill: ok(v.integrity) ? v.integrity : 0, lvl: L.integrity, dir: dir(hr2, 0.05), good: hr2 >= 0, delta: Math.abs(hr2) < 0.05 ? 'steady' : `${hr2 >= 0 ? '+' : ''}${r1(hr2)}/min` });
    const mr = this.trends.morale.perMin();
    this.setTile('morale', ok(v.morale) ? v.morale : 0, { fill: ok(v.morale) ? v.morale / 100 : 0, lvl: L.morale, dir: dir(mr, 0.05), good: mr >= 0, delta: Math.abs(mr) < 0.05 ? 'steady' : `${mr >= 0 ? '+' : ''}${r1(mr)}/min` });
    const crew = (c.teammates ?? []).filter((x: { alive: boolean }) => x.alive).length, wk = c.workers?.().length ?? 0;
    this.setTile('crew', crew + wk, { lvl: L.health === 'ok' ? 'ok' : L.health, dir: 0, delta: `${Math.round(clamp01(v.health) * 100)}% fit` });
    // the most urgent line, and the hood lamps
    const lines: [number, string, 'bad' | 'warn'][] = [];
    if (L.power === 'crit') lines.push([3, `Power failing${tm.power != null ? `: blackout in ${mmss(tm.power)}` : ''}. Build a generator or cut draw.`, 'bad']);
    if (L.oxygen === 'crit') lines.push([4, `Oxygen failing${tm.oxygen != null ? `: ${mmss(tm.oxygen)} of air` : ''}. Power the scrubbers.`, 'bad']);
    if (L.food === 'crit') lines.push([2, `Starving${tm.food != null ? `: ${mmss(tm.food)} left` : ''}. Gather or grow food.`, 'bad']);
    if (L.power === 'warn') lines.push([1, 'Battery low: draw is above generation.', 'warn']);
    if (L.oxygen === 'warn') lines.push([1, 'Oxygen low: keep the scrubbers powered.', 'warn']);
    if (L.food === 'warn') lines.push([1, 'Food running low: forage or farm.', 'warn']);
    if (L.integrity !== 'ok') lines.push([1, 'Pod hull damaged: weld it.', 'warn']);
    if (L.morale !== 'ok') lines.push([0, 'Crew morale low: rest, food, light.', 'warn']);
    lines.sort((a, b) => b[0] - a[0]);
    if (lines.length) this.st.set(lines[0][1], lines[0][2]); else this.st.set('All systems holding.', 'ok');
    const worst = lines[0]?.[2] ?? 'ok';
    if (worst !== this.lampsK && this.fr) { this.lampsK = worst; this.fr.lamp(0, worst === 'ok'); this.fr.lamp(1, worst === 'warn'); this.fr.lamp(2, worst === 'bad'); }
    this.drawAlerts();
  }
  // ------------------------------------------------------------------ V9: the pod AI alone (colony/vitals.ts podView)
  /** Unit 07 is the pod and lands with no one aboard, so the tiles are what it watches: POWER (made and drawn),
   *  BATTERY, STORES (how full the hold and containers are), HULL, and BEASTS once the ranch has any. The crew-era
   *  tiles (oxygen, food, morale, crew) come back as soon as someone who eats and breathes is aboard. */
  private podK = '';
  private podView() { const v = this.g.colony?.vitals as { podView?(): PodView } | undefined; return v?.podView?.() ?? null; }
  private podTiles(): boolean {
    const pv = this.podView(), v = this.g.colony?.vitals;
    const on = !!pv && !pv.crew;
    const key = on ? `pod|${!!pv!.beasts}|${!!pv!.teo}` : 'crew';
    if (key !== this.podK) {
      this.podK = key;
      const lab = (k: VitalK, l: string, u: string) => { const t = this.tiles.get(k)!; const e = t.el.querySelector('.c8-lab'); if (e) e.textContent = l; t.unit.textContent = u; t.icKey = ''; };
      if (on) { lab('power', 'POWER', 'kW'); lab('oxygen', 'BATTERY', '%'); lab('food', 'STORES', '%'); lab('crew', 'BEASTS', ''); lab('morale', pv!.teo ? 'TEO' : 'ROGUE', '%'); }
      else for (const k of ['power', 'oxygen', 'food', 'crew', 'morale'] as VitalK[]) lab(k, TILE[k][0], TILE[k][2]);
      // V9: the morale well reads TEO (the only human) while he lives, then the herd's ROGUE METER (its most stressed
      // beast): the six wells always full, never an empty slot
      this.tiles.get('morale')!.el.style.display = '';
      this.tiles.get('crew')!.el.style.display = on && !pv!.beasts ? 'none' : '';
    }
    if (!on || !pv || !v) return false;
    const L = v.levels, tm = (v.timers ?? {}) as Record<string, number | null | undefined>;
    const dir = (r: number, eps: number) => (r > eps ? 1 : r < -eps ? -1 : 0);
    const perMin = (r: number) => (Math.abs(r) < 0.05 ? 'steady' : `${r >= 0 ? '+' : ''}${r1(r)}/min`);
    this.setTile('power', pv.gen, { fill: pv.draw > 0 ? pv.gen / Math.max(pv.gen, pv.draw) : 1, lvl: pv.net < 0 && L.power !== 'ok' ? L.power : 'ok', dir: dir(pv.net, 0.05), good: pv.net >= 0, delta: `${r1(pv.draw)} draw`, icon: `bolt#|${pv.net >= 0 ? 'ok' : 'warn'}` });
    const br = this.trends.power.perMin() / Math.max(1, pv.batteryCap) * 100;
    this.setTile('oxygen', pv.charge * 100, { fill: pv.charge, lvl: L.power, dir: dir(br, 0.05), good: br >= 0, delta: tm.power != null ? mmss(tm.power) : perMin(br), icon: `battery#${Math.round(clamp01(pv.charge) * 5)}|${L.power}|${L.power === 'crit' && Math.floor(this.t * 3) % 2 === 0}` });
    const sf = pv.stores.fill;
    this.setTile('food', sf * 100, { fill: sf, lvl: sf > 0.97 ? 'crit' : sf > 0.85 ? 'warn' : 'ok', dir: 0, delta: `${pv.stores.items} items`, icon: 'crate#' });
    const hr2 = this.trends.hull.perMin() * 100;
    this.setTile('hull', clamp01(pv.hull) * 100, { fill: pv.hull, lvl: L.integrity, dir: dir(hr2, 0.05), good: hr2 >= 0, delta: Math.abs(hr2) < 0.05 ? 'steady' : `${hr2 >= 0 ? '+' : ''}${r1(hr2)}/min` });
    const hb = pv.beasts;
    if (hb) this.setTile('crew', hb.n, { lvl: L.food === 'crit' ? 'crit' : L.food === 'warn' || hb.content < hb.n ? 'warn' : 'ok', dir: 0, delta: !hb.n ? 'none yet' : hb.starving ? `${hb.starving} starving` : hb.hungry ? `${hb.hungry} hungry` : hb.fed !== undefined ? `${hb.fed} fed` : `${hb.content} calm`, icon: 'heart#' });
    const te = pv.teo;
    if (te) this.setTile('morale', te.well * 100, { fill: te.well, lvl: te.well < 0.35 ? 'crit' : te.well < 0.6 ? 'warn' : 'ok', dir: te.o2 !== null || te.coughs > 0 ? -1 : 0, good: false, delta: te.o2 !== null ? `O2 ${Math.round(te.o2)}%` : te.state, icon: 'worker#' });
    else {
      const rg = this.rogue(), sr = this.trends.rogue;
      sr.push(this.g.world?.time ?? this.t, rg.v);
      const r = sr.perMin();
      this.setTile('morale', rg.v, { fill: rg.v / 100, lvl: rg.lvl, dir: dir(r, 0.5), good: r <= 0, delta: rg.top ? (rg.phase === 'calm' ? rg.top.toUpperCase() : `${rg.top.toUpperCase()} ${rg.phase.toUpperCase()}`) : 'no herd', icon: `gauge#|${rg.lvl}` });
    }
    // the most urgent line, and the hood lamps
    const lines: [number, string, 'bad' | 'warn'][] = [];
    if (L.power === 'crit') lines.push([3, `Power failing${tm.power != null ? `: blackout in ${mmss(tm.power)}` : ''}. Build a generator or cut draw.`, 'bad']);
    if (L.power === 'warn') lines.push([1, 'Battery low: draw is above generation.', 'warn']);
    if (L.integrity !== 'ok') lines.push([2, 'Pod hull damaged: weld it.', L.integrity === 'crit' ? 'bad' : 'warn']);
    if (sf > 0.85) lines.push([1, sf > 0.97 ? 'Stores full: what comes in now has nowhere to go. Build a container.' : 'Stores nearly full: build a container.', 'warn']);
    if (pv.beasts && pv.beasts.content < pv.beasts.n) lines.push([0, `${pv.beasts.n - pv.beasts.content} beast${pv.beasts.n - pv.beasts.content > 1 ? 's' : ''} uneasy: check the ranch.`, 'warn']);
    // food matters only to the herd (fodder in the troughs) and Teo (his own camp)
    if (hb?.starving) lines.push([L.food === 'crit' ? 3 : 2, `${hb.starving} beast${hb.starving > 1 ? 's' : ''} starving${(hb.fodder ?? 0) < 1 ? ' and no fodder: mix some and fill the troughs.' : ': fill the troughs.'}`, L.food === 'crit' ? 'bad' : 'warn']);
    else if (hb?.hungry && L.food === 'warn') lines.push([1, `Fodder short: ${hb.hungry} beast${hb.hungry > 1 ? 's' : ''} hungry, ${hb.fodder ?? 0} in store.`, 'warn']);
    if (te && te.well < 0.6) lines.push([te.well < 0.35 ? 2 : 1, te.o2 !== null ? `Teo's filter is failing: his air reads ${Math.round(te.o2)}%.` : 'Teo is coughing badly.', te.well < 0.35 ? 'bad' : 'warn']);
    lines.sort((a, b) => b[0] - a[0]);
    if (lines.length) this.st.set(lines[0][1], lines[0][2]); else this.st.set('All systems holding.', 'ok');
    const worst = lines[0]?.[2] ?? 'ok';
    if (worst !== this.lampsK && this.fr) { this.lampsK = worst; this.fr.lamp(0, worst === 'ok'); this.fr.lamp(1, worst === 'warn'); this.fr.lamp(2, worst === 'bad'); }
    return true;
  }
  /** the herd's rogue meter (beasts/stress.ts): the most stressed beast, its phase; uneasy at 50, breaking at 80 */
  private rogue(): { v: number; top: string; phase: string; lvl: string; uneasy: number; breaking: number; rogue: number; n: number } {
    type B = { name: string; stress: { v: number; phase: string } };
    const all = ((this.g.beasts as { all?(): B[] } | undefined)?.all?.() ?? []);
    let top: B | null = null, uneasy = 0, breaking = 0, rogue = 0;
    for (const b of all) {
      if (!top || b.stress.v > top.stress.v) top = b;
      const p = b.stress.phase;
      if (p === 'uneasy') uneasy++; else if (p === 'breaking') breaking++; else if (p === 'rogue' || p === 'sulk') rogue++;
    }
    const lvl = rogue || breaking ? 'crit' : uneasy ? 'warn' : 'ok';
    return { v: top ? top.stress.v : 0, top: top?.name ?? '', phase: top?.stress.phase ?? 'calm', lvl, uneasy, breaking, rogue, n: all.length };
  }
  private podTip(k: VitalK): TipContent | null {
    const pv = this.podView(); if (!pv || pv.crew) return null;
    const s = pv.stores;
    switch (k) {
      case 'power': return { title: 'POWER', sub: 'WHAT THE POD MAKES AND DRAWS', desc: 'The pod reactor and every generator you build make power; the arms, drones, machines and lamps draw it. The difference charges or drains the battery.', rows: [['Generation', pv.gen.toFixed(1), 'kW'], ['Draw', pv.draw.toFixed(1), 'kW'], ['Net', `${pv.net >= 0 ? '+' : ''}${pv.net.toFixed(1)}`, 'kW']], status: pv.net >= 0 ? ['Charging', 'ok'] : ['Draining the battery', 'warn'] };
      case 'oxygen': return { title: 'BATTERY', sub: 'THE POD CELLS', desc: 'Stored charge between generation and draw. At zero the pod browns out and the arms stop.', rows: [['Charge', `${Math.round(pv.battery)} / ${pv.batteryCap}`, 'kWh'], ['Level', Math.round(pv.charge * 100), '%']], status: pv.charge < 0.12 ? ['Nearly flat', 'bad'] : pv.charge < 0.3 ? ['Low', 'warn'] : ['Holding', 'ok'] };
      case 'food': return { title: 'STORES', sub: 'THE HOLD AND THE CONTAINERS', desc: 'How full the pod\'s hold and every container are. What is gathered or made goes into them; when they are full it has nowhere to go.', rows: [['Full', Math.round(s.fill * 100), '%'], ['Items', s.items], ['Kinds', s.kinds], ['Containers', s.boxes]], status: s.fill > 0.97 ? ['Full', 'bad'] : s.fill > 0.85 ? ['Nearly full', 'warn'] : ['Room to spare', 'ok'] };
      case 'hull': return null;
      case 'morale': { const te = pv.teo; if (!te) { const r = this.rogue(); return { title: 'ROGUE METER', sub: 'THE HERD\'S MOST STRESSED BEAST', desc: 'Stress climbs 4 a minute for every need in the red (food or rest under 20, comfort below what the beast expects, neural load over capacity) and falls 6 a minute when all are green. At 50 a beast is uneasy (-20% work), at 80 it is about to break, at 100 it goes rogue for 45-90 s.', rows: [['Highest', Math.round(r.v), r.top ? `(${r.top})` : ''], ['Beasts', r.n], ['Uneasy', r.uneasy], ['About to break', r.breaking], ['Rogue or sulking', r.rogue]], status: r.rogue ? ['A beast has gone rogue', 'bad'] : r.breaking ? ['About to break: feed, bed and settle it', 'bad'] : r.uneasy ? ['Uneasy beasts work 20% slower', 'warn'] : r.n ? ['The herd is calm', 'ok'] : ['No beasts yet', 'ok'] }; } return { title: 'TEO BARRERA', sub: 'THE ONLY HUMAN', desc: 'Six years alone beside his own wreck. He eats from his camp and breathes through a suit filter that cracked in the crash; the pod reads his suit.', rows: [['Wellbeing', Math.round(te.well * 100), '%'], ['Suit air', te.o2 !== null ? Math.round(te.o2) : 'not reading', te.o2 !== null ? '%' : ''], ['Coughing fits', te.coughs], ['Food', 'his camp']], status: te.well < 0.35 ? ['Failing', 'bad'] : te.well < 0.6 ? [te.state === 'coughing' ? 'Coughing' : 'Short of air', 'warn'] : [te.coughs ? 'Coughing' : 'Well', te.coughs ? 'warn' : 'ok'] }; }
      case 'crew': { const b = pv.beasts; if (!b) return null; return { title: 'BEASTS', sub: 'THE HERD', desc: 'The beasts you caught or bred. They eat fodder from the troughs; a calm, fed beast works, a hungry or uneasy one slows, sulks or turns rogue.', rows: [['Beasts', b.n], ['Calm', b.content], ...(b.fed !== undefined ? [['Fed', b.fed], ['Hungry', b.hungry ?? 0], ['Starving', b.starving ?? 0], ['Fodder', b.fodder ?? 0, 'bales'], ['Health', Math.round((b.health ?? 1) * 100), '%']] as [string, string | number, string?][] : [])], status: !b.n ? ['None caught yet', 'ok'] : b.starving ? ['Starving', 'bad'] : b.hungry ? ['Hungry', 'warn'] : b.content < b.n ? ['Some are uneasy', 'warn'] : ['Fed and calm', 'ok'] }; }
      default: return null;
    }
  }

  // ------------------------------------------------------------------ the alert stack
  private drawAlerts() {
    type A = { id: number; text: string; level: string; t: number; real: number; at?: { x: number; z: number }; n: number };
    const c = this.g.colony, now = performance.now();
    const max = vhz() < 800 ? 2 : 3;
    const list = ((c?.alerts ?? []) as A[]).filter((a) => now - a.real < 60000 && a.level !== 'info').slice(0, max);
    const key = list.map((a) => a.id + ':' + a.n).join();
    if (key === this.alertKey) { for (const e of Array.from(this.alerts.children) as (HTMLElement & { _a?: A })[]) e.classList.toggle('old', !!e._a && now - e._a.real > 25000); return; }
    const fresh = !this.alertKey.split(',').includes(String(list[0]?.id) + ':' + list[0]?.n);
    this.alertKey = key;
    const keep = new Map<number, HTMLElement>(); for (const e of Array.from(this.alerts.children) as (HTMLElement & { _a?: A })[]) if (e._a) keep.set(e._a.id, e);
    const next: HTMLElement[] = [];
    for (const a of list) {
      let e = keep.get(a.id) as (HTMLDivElement & { _a?: A }) | undefined;
      if (!e || e.dataset.n !== String(a.n)) {
        e?.remove();
        e = document.createElement('div') as HTMLDivElement & { _a?: A }; e.className = `c8-al ${a.level}`; e.dataset.n = String(a.n);
        const l = document.createElement('i'); l.className = 'c8-al-l';
        const t = document.createElement('span'); t.className = 'k8-val c8-al-t'; t.textContent = a.text;
        const m = document.createElement('span'); m.className = 'k8-cap c8-al-m'; m.textContent = (a.n > 1 ? `x${a.n}  ` : '') + this.stamp(a.t);
        e.append(l, t, m);
        e.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        e.addEventListener('click', (ev) => { ev.stopPropagation(); if (a.at) { this.g.cam?.lookAt?.(a.at.x, a.at.z); uiSfx('tick', 0.5); } });
        if (a.at) e.title = 'Click to look there';
        e._a = a;
        requestAnimationFrame(() => { if (e!.isConnected) frame8(e!, { tone: a.level === 'crit' || a.level === 'bad' ? 'red' : a.level === 'good' ? 'olive' : 'dark', seed: 40 + (a.id % 5), guards: false, rivets: false, pad: 8 }); });
      }
      next.push(e);
    }
    for (const [, e] of keep) if (!next.includes(e)) e.remove();
    next.forEach((e, i) => { if (this.alerts.children[i] !== e) this.alerts.insertBefore(e, this.alerts.children[i] ?? null); });
    if (fresh && list[0]) { const e0 = next[0]; e0.classList.remove('in'); void e0.offsetWidth; e0.classList.add('in'); }
  }
  private stamp(t: number) { const d = ((t / ((this.g as unknown as { climate?: { dayLength?: number } }).climate?.dayLength ?? 240)) + 0.25) % 1; return `${String(Math.floor(d * 24)).padStart(2, '0')}:${String(Math.floor((d * 24 * 60) % 60)).padStart(2, '0')}`; }
}

let css = false;
function injectCornerCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
.c8 { position: fixed; left: 12px; top: 12px; z-index: 35; width: 432px; display: flex; flex-direction: column; gap: 8px; pointer-events: none; }
body.cine-on .c8, body.h7-ws-open .c8 { display: none !important; }
.c8-box { position: relative; padding: 36px 16px 14px; pointer-events: auto; }
.c8-top { display: flex; gap: 14px; align-items: stretch; }
.c8-globe { position: relative; flex: none; width: ${GLOBE}px; height: ${GLOBE}px; cursor: pointer; }
.c8-globe canvas { display: block; }
.c8-globe.c8-noglobe { display: grid; place-items: center; background: #05070c; }
.c8-clk { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; }
.c8-tl { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.c8-hour { color: #ffe7a8; }
.c8-sub { margin-top: -2px; }
.c8-keys { display: flex; gap: 6px; margin-top: 4px; }
.c8-keys .kkey-ic { width: 16px; height: 16px; }
.c8-gear { width: 16px; height: 16px; align-self: center; image-rendering: pixelated; flex: none; }
.c8-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 14px; }
.c8-tile { position: relative; min-width: 0; display: grid; grid-template-columns: 28px auto minmax(0, 1fr); grid-template-rows: 18px 18px; column-gap: 4px; align-items: center; padding: 5px 6px 5px 5px; cursor: pointer; transition: transform .16s cubic-bezier(.2,.9,.3,1.4); }
.c8-tile:hover { transform: translateY(-1px); }
.c8-tile .c8-tic { grid-row: 1 / 3; width: 26px; height: 26px; align-self: center; justify-self: center; }
.c8-tile .c8-lab { grid-column: 2 / 4; grid-row: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; padding-right: 18px; }
.c8-tile .c8-arw { grid-column: 3; grid-row: 1; justify-self: end; }
.c8-tile .c8-val { grid-column: 2; grid-row: 2; display: inline-flex; align-items: baseline; color: var(--k8-val); }
.c8-tile .c8-dl { grid-column: 3; grid-row: 2; justify-self: stretch; min-width: 0; overflow: hidden; text-overflow: ellipsis; text-align: right; }
.c8-tile::before { content: ''; position: absolute; inset: 3px; z-index: -1; pointer-events: none; background: linear-gradient(90deg, color-mix(in srgb, var(--c8c, #e8a83a) 16%, transparent) 0 2px, color-mix(in srgb, var(--c8c, #e8a83a) 7%, transparent) 2px 40%, transparent); }
.c8-tile .c8-bar { position: absolute; left: 36px; right: 8px; bottom: 1px; height: 4px; background: #06080a; box-shadow: 0 0 0 1px #030405, 0 2px 0 rgba(150,160,150,.16); pointer-events: none; }
.c8-tile .c8-bar::before, .c8-tile .c8-bar::after { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--k, 0) * 100%); -webkit-mask: repeating-linear-gradient(90deg, #000 0 5px, transparent 5px 6px); mask: repeating-linear-gradient(90deg, #000 0 5px, transparent 5px 6px); }
/* the loss trails behind as a pale ghost that drains a beat later; the fill eases in steps like a gauge */
.c8-tile .c8-bar::before { background: #e8dcc0; opacity: .5; transition: width .9s cubic-bezier(.5,0,.6,1) .45s; }
.c8-tile .c8-bar::after { background: linear-gradient(180deg, color-mix(in srgb, var(--c8c, #e8a83a) 52%, #fff6dc) 0 1px, var(--c8c, #e8a83a) 1px 3px, color-mix(in srgb, var(--c8c, #e8a83a) 62%, #000) 3px); transition: width .45s cubic-bezier(.2,.9,.3,1); }
.c8-tile[data-v=power] { --c8c: #f0a632; } .c8-tile[data-v=oxygen] { --c8c: #5ab4cc; } .c8-tile[data-v=food] { --c8c: #8cc46c; } .c8-tile[data-v=hull] { --c8c: #c4ccd2; } .c8-tile[data-v=morale] { --c8c: #de7aa8; } .c8-tile[data-v=crew] { --c8c: #d0563e; }
.c8-tile.crit { --c8c: #e8553a; } .c8-tile.warn { --c8c: #ffb02a; }
.c8-tile.warn { animation: k8-warnth 1.6s ease-in-out infinite; }
.c8-tile.warn .c8-val { color: var(--k8-warn); }
.c8-tile.crit { animation: k8-throb .8s ease-in-out infinite; }
.c8-tile.crit .c8-val, .c8-tile.crit .c8-lab { color: var(--k8-bad); }
.c8-st { margin: 10px 0 0 2px; }
.c8-alerts { display: flex; flex-direction: column; gap: 8px; pointer-events: none; }
.c8-al { position: relative; display: grid; grid-template-columns: 10px 1fr auto; column-gap: 8px; align-items: start; padding: 8px 12px 8px 10px; pointer-events: auto; cursor: pointer; transition: opacity .3s, transform .2s; }
.c8-al.in { animation: c8-in .35s cubic-bezier(.2,.9,.3,1.3); }
@keyframes c8-in { from { opacity: 0; transform: translateX(-24px); } to { opacity: 1; transform: none; } }
.c8-al:hover { transform: translateX(3px); }
.c8-al.old { opacity: .62; }
.c8-al-l { width: 8px; height: 8px; margin-top: 5px; background: #5cbfb4; color: #5cbfb4; box-shadow: 0 0 0 1px #050607, inset 1px 1px 0 rgba(255,255,255,.35), inset -1px -1px 0 rgba(0,0,0,.35); }
.c8-al.good .c8-al-l { background: #74c862; color: #74c862; }
.c8-al.warn .c8-al-l { background: #ffb02a; color: #ffb02a; animation: k8-led 1.2s steps(2) infinite; }
.c8-al.bad .c8-al-l, .c8-al.crit .c8-al-l { background: #e8553a; color: #e8553a; animation: k8-led .6s steps(2) infinite; }
.c8-al-t { white-space: normal; text-shadow: 1px 1px 0 #08090c; }
.c8-al.warn .c8-al-t { color: #ffe0a8; }
.c8-al-m { white-space: nowrap; }
`;
  document.head.append(s);
}
