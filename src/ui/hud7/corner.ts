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
import { accVars, type Sys } from './enamel';
import { gauge, lamp, knob, indURL, type Gauge, type Lamp } from './ind';
import { pxURL, hasPx } from '../icons8/px';

/** the pixel sprite a vital tile shows when its icon name has none (crew, the gauge) */
const VITAL_PX: Record<string, string> = { heart: 'hud:medkit', gauge: 'hud:compass' };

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
interface Tile { k: VitalK; el: HTMLDivElement; ic: HTMLCanvasElement; val: Counter; unit: HTMLSpanElement; arrow: HTMLImageElement; delta: HTMLSpanElement; lvl: string; icKey: string;
  /** V9 dial: its face, needle layer and sprite, the shown and wanted needle, a short history for the sparkline */
  gauge: Gauge; spr: HTMLImageElement; sys: Sys; k0: number; k1: number; hist: number[]; histT: number; sprK: string }
const TILE: Record<VitalK, [string, string, string]> = {
  power: ['POWER', 'battery', 'kWh'], oxygen: ['OXYGEN', 'o2', '%'], food: ['MEALS', 'meal', ''],
  hull: ['HULL', 'pod', '%'], morale: ['MORALE', 'badge', '%'], crew: ['CREW', 'worker', ''],
};
/** V9: each dial's system colour and its 32 x 32 sprite (the pod tiles' meanings: power made, battery, stores, hull,
 *  Teo or the herd's rogue meter, the beasts) */
const DIAL_SYS: Record<VitalK, Sys> = { power: 'power', oxygen: 'battery', food: 'stores', hull: 'hull', morale: 'teo', crew: 'beasts' };
const SPRITE: Record<VitalK, string> = { power: 'hud:bolt', oxygen: 'item:lumen_cell', food: 'hud:crate', hull: 'item:reinforced_plate', morale: 'hud:medkit', crew: 'item:egg' };
/** a short rolling history of raw values, sampled on the sim clock (so a paused game shows no trend) */
class Trend {
  private s: [number, number][] = [];
  push(t: number, v: number) { const l = this.s[this.s.length - 1]; if (l && t - l[0] < 2) return; this.s.push([t, v]); while (this.s.length > 20) this.s.shift(); }
  /** change per minute over the last ~30 s of sim time */
  perMin(): number { if (this.s.length < 3) return 0; const a = this.s[Math.max(0, this.s.length - 16)], b = this.s[this.s.length - 1]; const dt = b[0] - a[0]; return dt > 1 ? ((b[1] - a[1]) / dt) * 60 : 0; }
}

export class Corner {
  readonly el: HTMLDivElement;
  private box: HTMLDivElement; private fr: Frame8 | null = null;
  private globe: Globe8 | null = null; private globeKey = ''; private gWell: HTMLDivElement;
  private sol: HTMLSpanElement; private hour: HTMLSpanElement; private sub: HTMLDivElement;
  private keys: { k: 'pause' | 'x1' | 'x2' | 'x3'; b: HTMLButtonElement & { setOn(on: boolean): void }; on: boolean }[] = [];
  private lampEls: Lamp[] = []; private wiggle: VitalK | null = null;
  private tiles = new Map<VitalK, Tile>();
  private st: Status; private alerts: HTMLDivElement; private alertKey = '';
  private trends: Record<string, Trend> = { power: new Trend(), oxygen: new Trend(), food: new Trend(), hull: new Trend(), morale: new Trend(), rogue: new Trend() };
  private acc = 0; private t = 0; private lampsK = ''; private redrawN = 0;
  /** the Colony Index panel under the housing (shown once the index opens) */
  private ci: CiPanel;
  constructor(readonly g: G) {
    installKitStyle(); installFrame8CSS(); injectCornerCSS();
    const el = this.el = document.createElement('div'); el.className = 'h7-corner c8';
    const box = this.box = document.createElement('div'); box.className = 'c8-box';
    // V9 UI · THE INSTRUMENT CLUSTER. The planet in a brass porthole bezel overlapping a slim enamel arm that carries
    // the settlement's brass nameplate, the sol and the hour, the three status lamps and the TIME glyphs (floating
    // icons, a lamp lit under the running speed); under it six round DIALS hung on a rail, one per vital, each in its
    // system's colour: a cream face with a lit arc to the value, its 32 x 32 sprite printed on the face, a needle
    // that swings to the value, a sparkline of the last minute in the dial's foot, its name and rolling number below
    // V9 4.2: an olive steel plate carries the planet on a screen behind a bolted window, the settlement's aluminium
    // data plate, the three status lamps and the time keys; a grey plate under it carries six analogue gauges
    const top = document.createElement('div'); top.className = 'c8-top c9-head ind-p olive';
    this.gWell = document.createElement('div'); this.gWell.className = 'c8-globe ind-fr';
    const glassEl = document.createElement('i'); glassEl.className = 'ind-glass'; this.gWell.append(glassEl);
    const arm = document.createElement('div'); arm.className = 'c9-arm';
    const clk = document.createElement('div'); clk.className = 'c8-clk';
    const plateEl = document.createElement('div'); plateEl.className = 'c9-plate ind-np';
    const plateTx = document.createElement('span'); plateTx.className = 'ind-st'; plateTx.textContent = String(g.regionName ?? 'SETTLEMENT').toUpperCase(); plateEl.append(plateTx);
    // safety colours: green all well, amber attention, red danger
    this.lampEls = (['green', 'amber', 'red'] as const).map((c) => lamp(c, 'c9-lamp' + (c === 'green' ? '' : ' blink')));
    const lamps = document.createElement('div'); lamps.className = 'c9-lamps'; lamps.append(...this.lampEls);
    const tl = document.createElement('div'); tl.className = 'c8-tl';
    this.sol = document.createElement('span'); this.sol.className = 'k7-t32 c8-sol'; this.sol.textContent = 'SOL 1';
    this.hour = document.createElement('span'); this.hour.className = 'k7-t32 c8-hour'; this.hour.textContent = '06:00';
    tl.append(this.sol, this.hour);
    this.sub = document.createElement('div'); this.sub.className = 'k8-cap c8-sub'; this.sub.textContent = 'MORNING · 1x';
    // V9 4.2: the TIME SELECTOR, a rotary switch: the knob turns to the running speed; its four positions (pause, 1x,
    // 2x, 3x) are printed round it and each is pressable; the knob steps up a speed when pressed and turns with the wheel
    const keys = document.createElement('div'); keys.className = 'c8-keys c9-sel';
    const KEYDESC: Record<string, [string, string, string]> = { pause: ['PAUSE', 'Stop the clock. Orders can still be given while paused.', 'SPACE'], x1: ['NORMAL SPEED', 'Run the settlement at 1x.', '+ / -'], x2: ['FAST', 'Run the settlement at 2x.', '+ / -'], x3: ['FASTEST', 'Run the settlement at 3x.', '+ / -'] };
    const ANG = { pause: -75, x1: -25, x2: 25, x3: 75 } as const, R = 31, KX = 43, KY = 41;
    const kb = document.createElement('button'); kb.type = 'button'; kb.className = 'c9-kb'; kb.setAttribute('aria-label', 'TIME SELECTOR');
    const kn = knob('c9-knob'); kb.append(kn); kn.style.rotate = ANG.x1 + 'deg';
    const order = ['pause', 'x1', 'x2', 'x3'] as const;
    const cur = () => (this.g.paused ? 0 : Math.max(1, Math.min(3, this.g.speed ?? 1)));
    kb.addEventListener('click', () => { uiSfx('switch', 0.5); const i = cur(); this.speed(i === 0 ? ('x' + (this.g.speed ?? 1)) as 'x1' : order[i >= 3 ? 1 : i + 1]); });
    kb.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); const i = cur(), j = Math.max(0, Math.min(3, i + (e.deltaY < 0 ? 1 : -1))); if (j === i) return; uiSfx('switch', 0.4); this.speed(j === 0 ? 'pause' : order[j]); }, { passive: false });
    kb.addEventListener('pointerdown', (e) => e.stopPropagation());
    bindTip(kb, () => ({ title: 'TIME SELECTOR', desc: 'Turn it to set the clock: pause, 1x, 2x or 3x. Press it to step up a speed; the wheel turns it either way.', hint: [['SPACE', 'pause / resume'], ['+ / -', 'speed']] }));
    for (const k of order) {
      const a = (ANG[k] * Math.PI) / 180;
      const b = document.createElement('button') as HTMLButtonElement & { setOn(on: boolean): void }; b.type = 'button'; b.className = 'c9-spd c9-pos';
      b.style.left = (KX + R * Math.sin(a)).toFixed(1) + 'px'; b.style.top = (KY - R * Math.cos(a)).toFixed(1) + 'px';
      b.append(hudIcon(k, 24, '', 'c8-kic'));
      b.setOn = (on: boolean) => { if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); if (on) { kn.style.rotate = ANG[k] + 'deg'; pop(b, 0.35); } } };
      b.addEventListener('click', () => { uiSfx('switch', 0.5); this.speed(k); });
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') uiSfx('hover', 0.3); });
      b.setAttribute('aria-label', KEYDESC[k][0]);
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      bindTip(b, () => ({ title: KEYDESC[k][0], desc: KEYDESC[k][1], status: this.keys.find((x) => x.k === k)?.on ? ['Running now', 'ok'] : undefined, hint: [[KEYDESC[k][2], k === 'pause' ? 'pause / resume' : 'this speed']] }));
      keys.append(b); this.keys.push({ k, b, on: false });
    }
    keys.append(kb);
    const row1 = document.createElement('div'); row1.className = 'c9-row1'; row1.append(plateEl, lamps);
    const row2 = document.createElement('div'); row2.className = 'c9-row2'; row2.append(tl, keys);
    clk.append(row1, row2, this.sub);
    arm.append(clk);
    top.append(arm, this.gWell);
    // ---- the dials
    const grid = document.createElement('div'); grid.className = 'c8-grid c9-dials ind-p grey';
    for (const k of ['power', 'oxygen', 'food', 'hull', 'morale', 'crew'] as VitalK[]) {
      const t = document.createElement('div'); t.className = 'c8-tile c9-ins'; t.dataset.v = k;
      const sys = DIAL_SYS[k]; accVars(t, sys);
      const dial = document.createElement('div'); dial.className = 'c9-dial';
      const gg = gauge('c9-gauge');
      const spr = document.createElement('img'); spr.className = 'c9-spr'; spr.alt = ''; spr.draggable = false;
      const ic = hudIcon(TILE[k][1], 26, '', 'c8-tic');
      gg.el.insertBefore(spr, gg.ndl);
      dial.append(gg.el);
      const lab = document.createElement('span'); lab.className = 'ind-st c8-lab'; lab.textContent = TILE[k][0];
      const arrow = deltaArrow(0); arrow.classList.add('c8-arw');
      const vw = document.createElement('span'); vw.className = 'c8-val';
      const val = new Counter(vw, { size: 16, sound: false });
      const unit = document.createElement('span'); unit.className = 'k8-unit'; unit.textContent = TILE[k][2]; vw.append(unit, arrow);
      const delta = document.createElement('span'); delta.className = 'k8-cap c8-dl'; delta.textContent = '';
      t.append(dial, lab, delta, vw);
      grid.append(t);
      const tile: Tile = { k, el: t, ic, val, unit, arrow, delta, lvl: 'ok', icKey: '', gauge: gg, spr, sys, k0: 0, k1: 0, hist: [], histT: -99, sprK: '' };
      this.tiles.set(k, tile); this.paintDial(tile);
      t.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { uiSfx('hover', 0.25); this.wiggle = k; } });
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
    void name;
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
  dispose() { this.globe?.dispose(); this.globe = null; this.ci.dispose(); }
  // ------------------------------------------------------------------ tooltips with the real numbers
  /** HUD v11 reads the vitals here (the gauge drum) */
  readonly vals: Partial<Record<VitalK, { v: number; fill?: number; lvl?: string; delta?: string }>> = {};
  vitalTip(k: string): TipContent { return this.tip(k as VitalK); }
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
  private setTile(k: VitalK, value: number, o: { lvl?: string; dir?: number; good?: boolean; delta?: string; icon?: string; fmt?: (n: number) => string; fill?: number }) {
    this.vals[k] = { v: value, fill: o.fill, lvl: o.lvl, delta: o.delta };
    const t = this.tiles.get(k)!;
    if (o.fill !== undefined) { t.k1 = clamp01(o.fill); t.el.style.setProperty('--k', String(t.k1)); }
    else t.k1 = clamp01(value / Math.max(1, value, 8));
    t.val.set(Math.round(value));
    const lvl = o.lvl ?? 'ok';
    if (lvl !== t.lvl) {
      const worse = (lvl === 'crit') || (lvl === 'warn' && t.lvl === 'ok');
      t.lvl = lvl; t.el.classList.toggle('warn', lvl === 'warn'); t.el.classList.toggle('crit', lvl === 'crit');
      if (worse) { shake(t.el, 4); uiSfx(lvl === 'crit' ? 'error' : 'bong', 0.45); } else pop(t.el, 0.4);
    }
    setArrow(t.arrow, o.dir ?? 0, o.good ?? (o.dir ?? 0) >= 0);
    // a steady reading shows no arrow (a flat dash after every value crowded the six readouts at 720p)
    t.el.classList.toggle('c9-steady', !(o.dir ?? 0));
    const d = o.delta ?? ''; if (t.delta.textContent !== d) t.delta.textContent = d;
    t.delta.classList.toggle('k8-good', (o.dir ?? 0) !== 0 && !!o.good && lvl === 'ok'); t.delta.classList.toggle('k8-bad', lvl === 'crit' || ((o.dir ?? 0) < 0 && o.good === false));
    if (o.icon && o.icon !== t.icKey) {
      // the 32 x 32 pixel sprite for every vital (the dial and the value carry the level, so a state-drawn studio
      // render is never needed); a vital with no sprite of its own borrows the nearest object's
      t.icKey = o.icon; const [n, s] = o.icon.split('#'); const px = hasPx(n) ? n : VITAL_PX[n];
      paintHudIcon(t.ic, px ?? n, 26, px ? '' : s ?? '');
    }
    this.paintDial(t);
  }
  /** a gauge: its needle eased toward the value (a wiggle while hovered); the sprite printed on its face */
  private paintDial(t: Tile) {
    const now = this.t;
    t.k0 += (t.k1 - t.k0) * 0.45; if (Math.abs(t.k1 - t.k0) < 0.004) t.k0 = t.k1;
    const wig = this.wiggle === t.k ? Math.sin(now * 40) * 0.02 : 0; if (this.wiggle === t.k && now % 1 > 0.6) this.wiggle = null;
    t.gauge.set(t.k0 + wig);
    const key = SPRITE[t.k] + (t.k === 'morale' && this.podK.endsWith('|false') ? 'r' : '');
    if (key !== t.sprK) { const u = pxURL(t.k === 'morale' && key.endsWith('r') ? 'hud:helix' : SPRITE[t.k], 32); if (u) { t.sprK = key; t.spr.src = u; } }
  }
  update(dt: number) {
    this.ci.update(dt);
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
    if (worst !== this.lampsK) { this.lampsK = worst; this.lampEls.forEach((l, i) => l.classList.toggle('on', i === (worst === 'ok' ? 0 : worst === 'warn' ? 1 : 2))); }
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
    if (worst !== this.lampsK) { this.lampsK = worst; this.lampEls.forEach((l, i) => l.classList.toggle('on', i === (worst === 'ok' ? 0 : worst === 'warn' ? 1 : 2))); }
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
        e = document.createElement('div') as HTMLDivElement & { _a?: A }; e.className = `c8-al ind-p dark ${a.level}`; e.dataset.n = String(a.n);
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
.c8 { position: fixed; left: 10px; top: 10px; z-index: 35; width: 420px; display: flex; flex-direction: column; gap: 6px; pointer-events: none; }
body.cine-on .c8, body.h7-ws-open .c8 { display: none !important; }
.c8-box { position: relative; padding: 0; pointer-events: none; }
.c8-box > * { pointer-events: auto; }
/* the head: the globe in its brass porthole over the enamel arm's left end */
.c9-head { position: relative; height: 112px; display: block; }
.c8-globe { position: absolute; left: 0; top: 0; width: 112px; height: 112px; flex: none; cursor: pointer; z-index: 2; transition: transform .25s cubic-bezier(.2,.9,.3,1.5); }
.c8-globe:hover { transform: rotate(-4deg) scale(1.03); }
.c8-globe > canvas:not(.c9-bezel) { position: absolute; left: 14px; top: 14px; display: block; clip-path: circle(50%); }
.c9-bezel { position: absolute; left: 0; top: 0; z-index: 2; pointer-events: none; image-rendering: pixelated; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.55)); }
.c8-globe.c8-noglobe { display: block; background: none; }
.c8-globe.c8-noglobe > canvas:not(.c9-bezel) { left: 24px; top: 24px; }
.c9-arm { position: absolute; left: 86px; right: 0; top: 10px; height: 92px; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.45)); }
.c9-arm .c8-clk { position: relative; z-index: 1; display: flex; flex-direction: column; padding: 9px 12px 0 36px; gap: 2px; }
.c9-row1 { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.c9-plate { position: relative; padding: 1px 12px 1px; color: #2a1c08 !important; text-shadow: 0 1px 0 rgba(255,236,170,.6) !important; font-size: 18px; line-height: 20px; max-width: 200px; overflow: hidden; text-overflow: ellipsis; }
.c9-plate .k7-skin { z-index: -1 !important; }
.c9-lamps { display: flex; gap: 5px; }
.c9-lamp { position: relative; width: 14px; height: 14px; display: block; }
.c9-lamp canvas { position: absolute; inset: 0; }
.c9-lamp .c9-on { opacity: 0; }
.c9-lamp.on .c9-on { opacity: 1; filter: drop-shadow(0 0 4px var(--lc)); }
.c9-lamp:nth-child(1) { --lc: #73b073; } .c9-lamp:nth-child(2) { --lc: #f0c937; } .c9-lamp:nth-child(3) { --lc: #cf6066; }
.c9-lamp:nth-child(2).on .c9-on { animation: k8-led 1.2s steps(2) infinite; }
.c9-lamp:nth-child(3).on .c9-on { animation: k8-led .5s steps(2) infinite; }
.c9-row2 { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.c8-tl { display: flex; align-items: baseline; gap: 12px; }
.c8-sol { color: #f4eed8; }
.c8-hour { color: #ffd86a; font-family: 'OW Sub', monospace; }
.c8-sub { font-family: 'OW Num', monospace; font-size: 11px; line-height: 12px; letter-spacing: .08em; color: #9fb4b4; text-shadow: 1px 1px 0 #08090c; margin-top: -1px; }
.c8-keys { display: flex; gap: 0; margin: 0; }
.c8-keys.c9-sel { position: relative; display: block; flex: none; width: 86px; height: 60px; margin: -6px 4px -4px 0; }
.c9-sel .c9-pos { position: absolute; width: 22px; height: 22px; margin: -11px 0 0 -11px; }
.c9-sel .c9-pos canvas, .c9-sel .c9-pos img { width: 18px !important; height: 18px !important; }
.c9-sel .c9-pos::after { display: none; }
.c9-kb { position: absolute; left: 24px; top: 22px; width: 38px; height: 38px; padding: 0; margin: 0; border: 0; background: none; cursor: pointer; border-radius: 50%; }
.c9-kb .c9-knob { display: block; width: 38px; height: 38px; transition: rotate .28s cubic-bezier(.3,1.5,.5,1); filter: drop-shadow(0 3px 2px rgba(0,0,0,.6)); }
.c9-kb:hover .c9-knob { filter: drop-shadow(0 3px 2px rgba(0,0,0,.6)) brightness(1.15); }
.c9-kb:active .c9-knob { scale: .96; }
.c9-spd { position: relative; width: 30px; height: 34px; border: 0; padding: 0; margin: 0; background: none; cursor: pointer; display: grid; place-items: center; }
.c9-spd canvas { display: block; width: 24px; height: 24px; filter: drop-shadow(1px 2px 0 #08090c) brightness(.72) saturate(.6); transition: filter .15s, transform .2s cubic-bezier(.2,.9,.3,1.6); }
.c9-spd::after { content: ''; position: absolute; left: 9px; right: 9px; bottom: 1px; height: 4px; background: #2a2414; box-shadow: 0 0 0 1px #08090c; transition: background .15s, box-shadow .15s; }
.c9-spd:hover canvas { filter: drop-shadow(1px 2px 0 #08090c) brightness(1.1); transform: translateY(-2px) rotate(-6deg); }
.c9-spd.on canvas { filter: drop-shadow(1px 2px 0 #08090c) brightness(1.15) drop-shadow(0 0 4px rgba(255,200,80,.6)); }
.c9-spd.on::after { background: #ffc24a; box-shadow: 0 0 0 1px #08090c, 0 0 6px #ffb02a; }
/* the dials hung on their rail */
.c9-dials { position: relative; display: flex; justify-content: space-between; gap: 0; margin: 2px 0 0; padding: 0 2px; grid-template-columns: none; }
.c9-dbar { position: absolute; left: 20px; right: 20px; top: 28px; height: 12px; z-index: 0; pointer-events: none; filter: drop-shadow(2px 2px 0 rgba(5,6,8,.45)); }
.c9-ins { position: relative; z-index: 1; width: 68px; display: flex; flex-direction: column; align-items: center; padding: 0; cursor: default; transform-origin: 50% 30%; transition: transform .2s cubic-bezier(.2,.9,.3,1.6); }
.c9-ins:hover { transform: translateY(-2px) rotate(-2deg); }
.c9-dial { position: relative; width: 68px; height: 68px; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.55)); }
.c9-dial canvas, .c9-dial img { position: absolute; image-rendering: pixelated; pointer-events: none; }
.c9-face, .c9-ndl { left: 0; top: 0; width: 68px; height: 68px; }
.c9-spr { left: 18px; top: 16px; width: 32px; height: 32px; opacity: .92; }
.c9-ins .c8-lab { display: block; margin-top: 1px; font-family: 'OW Num', monospace; font-size: 11px; line-height: 12px; letter-spacing: .06em; color: var(--acc); text-shadow: -2px 0 #08090c, 2px 0 #08090c, 0 -2px #08090c, 0 2px #08090c, 2px 2px #08090c; text-transform: uppercase; }
.c9-ins .c8-dl { display: none; margin-top: 1px; font-family: 'OW Num', monospace; font-size: 11px; line-height: 12px; max-width: 76px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: -2px 0 #08090c, 2px 0 #08090c, 0 -2px #08090c, 0 2px #08090c, 2px 2px #08090c; }
.c9-ins .c8-val { display: inline-flex; align-items: center; gap: 0; color: #fff4d8; margin-top: 1px; }
.c9-ins .k8-unit { margin-left: 3px; font-family: 'OW Num', monospace; font-size: 11px; line-height: 12px; letter-spacing: .08em; color: #c8bea0; text-shadow: -1px 0 #08090c, 1px 0 #08090c, 0 -1px #08090c, 0 1px #08090c, 1px 2px #08090c; align-self: flex-end; margin-bottom: 2px; }
.c9-ins .c8-arw { width: 9px; height: 8px; margin-left: 3px; }
.c9-ins.c9-steady .c8-arw { display: none; }
.c9-ins.warn .c8-lab, .c9-ins.crit .c8-lab { display: none; }
.c9-ins.warn .c8-dl, .c9-ins.crit .c8-dl { display: block; }
.c9-ins.warn .c8-dl { color: var(--k8-warn); }
.c9-ins.crit .c8-dl { color: var(--k8-bad); }
.c9-ins.warn .c8-val { color: var(--k8-warn); }
.c9-ins.crit .c8-val { color: var(--k8-bad); }
.c9-ins.warn .c9-dial { animation: c9-warn 1.6s ease-in-out infinite; }
.c9-ins.crit .c9-dial { animation: c9-crit .7s ease-in-out infinite; }
@keyframes c9-warn { 50% { filter: drop-shadow(2px 3px 0 rgba(5,6,8,.55)) drop-shadow(0 0 6px rgba(255,190,80,.7)); } }
@keyframes c9-crit { 50% { filter: drop-shadow(2px 3px 0 rgba(5,6,8,.55)) drop-shadow(0 0 9px rgba(255,70,40,.9)); transform: rotate(-3deg); } }
.c8-st { margin: 4px 0 0 4px; }
.c8-st[data-k=ok] { display: none; }
.c8-alerts { display: flex; flex-direction: column; gap: 8px; pointer-events: none; }
.c8-al { position: relative; display: grid; grid-template-columns: 10px 1fr auto; column-gap: 8px; align-items: start; padding: 8px 12px 8px 10px; pointer-events: auto; cursor: pointer; transition: opacity .3s, transform .2s; }
.c8-al.in { animation: c8-in .35s cubic-bezier(.2,.9,.3,1.3); }
@keyframes c8-in { from { opacity: 0; transform: translateX(-24px); } to { opacity: 1; transform: none; } }
.c8-al:hover { transform: translateX(3px); }
.c8-al.old { opacity: .62; }
.c8-al-l { width: 8px; height: 8px; margin-top: 5px; background: #40f0e0; color: #40f0e0; box-shadow: 0 0 0 1px #050607, 0 0 6px currentColor; }
.c8-al.good .c8-al-l { background: #4cff78; color: #4cff78; }
.c8-al.warn .c8-al-l { background: #ffb02a; color: #ffb02a; animation: k8-led 1.2s steps(2) infinite; }
.c8-al.bad .c8-al-l, .c8-al.crit .c8-al-l { background: #ff4a2a; color: #ff4a2a; animation: k8-led .6s steps(2) infinite; }
.c8-al-t { white-space: normal; text-shadow: 1px 1px 0 #08090c; }
.c8-al.warn .c8-al-t { color: #ffe0a8; }
.c8-al-m { white-space: nowrap; }
/* ---- V9 4.2 · the industrial cluster (overrides the v9 enamel rules above) */
.c8 { width: 424px; }
.c9-head { height: auto; display: flex; align-items: center; gap: 12px; padding: 13px 14px 13px 14px; --ind-b: 20px; }
.c8-globe { position: relative; left: auto; top: auto; width: 84px; height: 84px; background: radial-gradient(circle at 50% 50%, #0b1416, #030405 70%); --ind-fb: 13px; --ind-fo: 7px; }
.c8-globe:hover { transform: none; filter: brightness(1.12); }
.c8-globe > canvas { position: absolute !important; left: 0 !important; top: 0 !important; z-index: 1; }
.c8-globe.c8-noglobe > canvas { left: 10px !important; top: 10px !important; }
.c9-arm { position: relative; left: auto; right: auto; top: auto; height: auto; flex: 1; min-width: 0; filter: none; }
.c9-arm .c8-clk { padding: 0 0 0 6px; gap: 3px; }
.c9-plate { padding: 3px 12px 2px; max-width: 196px; line-height: 16px; color: var(--ind-ink) !important; text-shadow: none !important; --ind-b: 10px; }
.c9-plate .ind-st { font-size: 14px; letter-spacing: .12em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
.c9-lamps { gap: 3px; }
.c9-lamp { width: 18px; height: 18px; }
.c9-lamp canvas { display: none; }
.c8-sol, .c8-hour { font-family: 'IND Plate', monospace !important; font-size: 22px !important; line-height: 26px !important; letter-spacing: .04em; color: var(--ind-paint) !important; text-shadow: 0 1px 0 rgba(0,0,0,.75), 0 0 1px rgba(0,0,0,.8) !important; }
.c8-sub { font-family: 'IND Stencil', monospace !important; font-size: 11px !important; letter-spacing: .14em !important; color: #d6ceb2 !important; text-shadow: 0 1px 0 rgba(0,0,0,.7) !important; }
.c9-spd { width: 30px; height: 30px; }
.c9-spd .ind-key { position: absolute; inset: 0; width: 30px; height: 30px; }
.c9-spd canvas { position: relative; z-index: 1; width: 18px !important; height: 18px !important; filter: brightness(.85) saturate(.7) !important; transform: none !important; }
.c9-spd:hover canvas { filter: brightness(1.15) !important; }
.c9-spd.on canvas { filter: brightness(1.2) drop-shadow(0 0 3px rgba(255,174,26,.9)) !important; translate: 0 1px; }
.c9-spd::after { left: 12px; right: 12px; bottom: -5px; height: 3px; background: #2b2416; box-shadow: 0 0 0 1px #050505; }
.c9-spd.on::after { background: var(--ind-amb); box-shadow: 0 0 0 1px #050505, 0 0 5px var(--ind-amb); }
.c9-dials { margin: 6px 0 0; padding: 12px 10px 9px; gap: 0; --ind-b: 16px; }
.c9-dbar { display: none; }
.c9-ins { width: 66px; }
.c9-ins:hover { transform: translateY(-1px); }
.c9-dial { width: 64px; height: 64px; filter: none; }
.c9-gauge { width: 64px; height: 64px; }
.c9-gauge .c9-spr { position: absolute; inset: auto; left: 16px; top: 29px; width: 32px; height: 32px; mix-blend-mode: multiply; opacity: .8; }
.c9-ins .c8-lab { margin-top: 2px; font-family: 'IND Stencil', monospace; font-size: 10px; line-height: 12px; letter-spacing: .1em; color: var(--ind-paint); text-shadow: 0 1px 0 rgba(0,0,0,.75); }
.c9-ins .c8-dl { font-family: 'IND Stencil', monospace; font-size: 10px; line-height: 12px; text-shadow: 0 1px 0 rgba(0,0,0,.8); }
.c9-ins .c8-val { font-family: 'IND Plate', monospace; font-size: 14px; line-height: 16px; color: var(--ind-paint); text-shadow: 0 1px 0 rgba(0,0,0,.75); }
.c9-ins .c8-val .k7-count, .c9-ins .c8-val .k7-count * { font-family: 'IND Plate', monospace !important; font-size: 14px !important; text-shadow: 0 1px 0 rgba(0,0,0,.8) !important; -webkit-font-smoothing: antialiased; }
.c9-ins.warn .c8-val .k7-count { color: var(--ind-amb); } .c9-ins.crit .c8-val .k7-count { color: var(--ind-red); }
.c9-ins .k8-unit { font-family: 'IND Stencil', monospace; font-size: 9px; color: #c9c1a5; text-shadow: 0 1px 0 rgba(0,0,0,.7); }
.c9-ins.warn .c9-dial { animation: c9i-warn 1.6s ease-in-out infinite; }
.c9-ins.crit .c9-dial { animation: c9i-crit .7s ease-in-out infinite; }
@keyframes c9i-warn { 50% { filter: drop-shadow(0 0 6px rgba(255,174,26,.8)); } }
@keyframes c9i-crit { 50% { filter: drop-shadow(0 0 8px rgba(255,75,50,.95)); } }
.c8-al { padding: 9px 14px 9px 12px; --ind-b: 12px; }
.c8-st { position: relative; isolation: isolate; margin: 6px 0 0; padding: 8px 14px 8px 12px; }
.c8-st::before { content: ''; position: absolute; inset: 0; z-index: -1; border-style: solid; border-width: 12px; border-image: url("${indURL('plate_dark')}") 40 fill / 12px round; filter: drop-shadow(0 2px 0 rgba(0,0,0,.5)); }
.c8-st, .c8-st * { font-family: 'IND Stencil', monospace !important; font-size: 14px !important; line-height: 17px !important; letter-spacing: .06em; text-shadow: 0 1px 0 rgba(0,0,0,.75) !important; -webkit-font-smoothing: antialiased; }
.c8-al .c8-al-t { font-family: 'IND Stencil', monospace; font-size: 13px; line-height: 16px; letter-spacing: .06em; color: var(--ind-paint); text-shadow: 0 1px 0 rgba(0,0,0,.7); }
.c8-al-l { border-radius: 50%; width: 9px; height: 9px; }
`;
  document.head.append(s);
}
