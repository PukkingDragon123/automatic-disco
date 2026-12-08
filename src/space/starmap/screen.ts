// The star map (V9 section 3): pushed over the base (M, or the MAP key on the base HUD; M / ESC goes back). One sector
// of twelve nodes under the shared RTS camera; the base's clock runs on underneath (FleetSystem.tick). The HUD, in
// the base HUD's kit:
//   SECTOR (top left)    nodes held of five (pips), credits and the hold: fuel, missiles, parts, ore, ice, carbon,
//                        salvage (each its model's icon), the hold's fill in an LED well
//   CLOCK (top)          the sol and time, pause / 1x / 2x / 3x, the ROCK key back to the base
//   NODE (top right)     the selected node: its picture, owner and badge, what it is, its yield, the pirates holding
//                        it, the traders docked there (HAIL to trade, RAID), the route there (distance, time, fuel)
//                        and the actions: TRAVEL, TRADE, CLAIM, REPAIR
//   FLEET (left)         a card per hull (hull, shield, guns, missiles), where it is, the hull on the slip
//   LOG (bottom left)    the sector's last few lines
// Mouse: left-click a node to select it, right-click to travel there (hover shows the route). Contacts stop the clock
// and open the CONTACT panel: the enemy captain, both sides' hulls, the odds; COMMAND (a battle screen), AUTO-RESOLVE
// or WITHDRAW. Trades open the trade screen (trade/screen.ts) over the map.
import * as THREE from 'three';
import type { Engine, Screen } from '../../app/engine';
import type { Input } from '../../app/input';
import { RtsCam } from '../../app/rtsCam';
import { type Post, resetGrade } from '../../gfx/post';
import { panel, pkey, bindTip, showTip, hideTip, type Panel, type PKey, type TipContent } from '../../ui/kit/panel';
import { uiSfx } from '../../ui/kit/sound';
import { pop } from '../../ui/kit/juice';
import { portrait } from '../../limbo/human/portrait';
import { CLASSES, FACTIONS, GOODS, GOOD_IDS, worth, type GoodId } from '../fleet/data';
import { CAPTAINS } from '../fleet/captains';
import { installFleetCSS, shipCard, badgeEl, goodIcon, nodeIcon, shipIcon, elx, mmss, faceEl, preloadFleet, type ShipCard } from '../fleet/theme';
import { pixIcon } from '../ui/pixicons';
import { px, ledBar } from '../ui/theme';
import { fsfx, preloadFleetSfx, bed } from '../fleet/audio';
import type { FleetSystem, TradeWith } from '../fleet/system';
import { sideWorth, type BattleResult } from '../battle/sim';
import { WIN_NODES, type Contact, type SectorEvent, type SNode } from './sector';
import { StarmapView, MS } from './view';
import { TradePanel } from '../trade/screen';

const SPEEDS = [0, 1, 2, 3];
const KIND_NAME: Record<SNode['kind'], string> = { home: 'HOME ROCK', station: 'TRADE STATION', field: 'ASTEROID FIELD', derelict: 'DERELICT FIELD', pirate: 'PIRATE BASE' };
const NODE_MODEL: Record<SNode['kind'], string> = { home: 'space/asteroid', station: 'space/station', field: 'space/asteroid', derelict: 'space/debris', pirate: 'space/pirate_base' };
const MAT_GOOD: Record<string, GoodId> = { ore: 'ore', ice: 'ice', carbon: 'carbon' };

interface Modal { el: HTMLElement; dispose(): void; tick?(dt: number): void }

export class StarmapScreen implements Screen {
  readonly view: StarmapView;
  readonly cam: RtsCam;
  speed = 1;
  private root: HTMLDivElement;
  private tags: HTMLDivElement;
  private panels: Panel[] = [];
  private modal: Modal | null = null;
  private off: (() => void)[] = [];
  private ray = new THREE.Raycaster();
  private hudT = 0;
  private sel = -1;
  private nodeKey = '';
  private fleetKey = '';
  private logKey = '';
  private spdKeys: PKey[] = [];
  private secEls!: { held: HTMLSpanElement; pips: HTMLElement[]; cells: Map<string, HTMLSpanElement>; hold: HTMLCanvasElement; holdV: HTMLSpanElement };
  private clk!: { sol: HTMLSpanElement; t: HTMLSpanElement };
  private nodeP!: Panel;
  private fleetP!: Panel;
  private logP!: Panel;
  private cards = new Map<string, ShipCard>();
  private tagEls = new Map<string, HTMLDivElement>();
  private hoverTip = -1;
  private contactShown: Contact | null = null;
  /** HAIL pressed far off: trade with this merchant once the fleet docks at its node */
  private hailOnArrival: { node: number; id: number } | null = null;
  /** where each tag sat last frame (the layout prefers it: tags do not hop) */
  private tagSlot = new Map<string, number>();
  private V = new THREE.Vector3();
  ready = false;

  constructor(readonly engine: Engine, readonly input: Input, readonly sys: FleetSystem) {
    installFleetCSS();
    const s = sys.sector!;
    this.view = new StarmapView(s);
    this.cam = new RtsCam(engine.w / engine.h);
    this.cam.minDist = 34; this.cam.maxDist = 150;
    this.cam.bounds = { x0: -10, z0: 0, x1: 140, z1: 72 };
    this.cam.dist = this.cam.distGoal = 116; this.cam.yaw = this.cam.yawGoal = 0;
    this.cam.cam.far = 3000; this.cam.cam.updateProjectionMatrix();
    const fn = s.nodes[s.fleet.at];
    this.cam.lookAt(Math.max(52, Math.min(78, fn.x * MS + 6)), 36, true);
    this.root = elx('div', 'fl-hud', document.body);
    this.tags = elx('div', 'fl-tags', document.body);
    this.sel = s.fleet.to >= 0 ? s.fleet.to : s.fleet.at;
    preloadFleetSfx();
    void preloadFleet().then(() => this.view.load()).then(() => { this.buildHud(); this.ready = true; bed('drone', true, 0.14); bed('radio', true, 0.06); fsfx('radio', { vol: 0.35 }); });
    this.bindInput();
    this.off.push(sys.on((e) => this.onEvent(e)));
  }
  get s() { return this.sys.sector!; }

  // ---------------------------------------------------------------- HUD
  private buildHud() {
    const R = this.root;
    // sector
    const sp = panel({ title: 'SECTOR', tone: 'gun', lamps: ['green', 'amber'], cls: 'fl-sec', serial: 'NAV-7', stencil: 'UNAA MERIDIAN · SECTOR 2031' });
    const held = elx('div', 'fl-held', sp.body);
    elx('span', 'mr-st', held, 'HELD');
    const hv = elx('span', 'k7-t32', held, '');
    const pp = elx('div', 'pp', held), pips: HTMLElement[] = [];
    for (let i = 0; i < WIN_NODES; i++) pips.push(elx('i', '', pp));
    bindTip(held, () => ({ title: 'NODES HELD', desc: `Hold ${WIN_NODES} nodes (the rock counts) to win the sector: clear a field of pirates and plant a claim beacon (3 parts), or break Corsair Rock.`, rows: this.s.nodes.filter((n) => n.owner === 'player').map((n) => [n.name, KIND_NAME[n.kind]] as [string, string]) }));
    const stock = elx('div', 'fl-stock', sp.body), cells = new Map<string, HTMLSpanElement>();
    const cell = (k: string, icon: HTMLCanvasElement, label: string, tip: () => TipContent) => {
      const g = elx('div', 'g fl-well', stock); const ic = px(icon, 1, 'ic'); g.append(ic); elx('span', 'mr-st', g, label); cells.set(k, elx('span', 'k7-t16', g, '0')); bindTip(g, tip);
    };
    cell('cr', pixIcon('credits')!, 'CR', () => ({ title: 'CREDITS', desc: 'Coin for the stations: goods, hulls from the yards, repairs. Earned by trade, bounties on pirate hulls and salvage.' }));
    for (const g of ['fuel', 'missiles', 'parts', 'ore', 'ice', 'carbon', 'salvage'] as GoodId[]) cell(g, goodIcon(g, 22)!, GOODS[g].name.slice(0, 7), () => ({ title: GOODS[g].name, desc: GOODS[g].desc, rows: [['IN THE HOLD', this.s.fleet.hold[g], GOODS[g].unit], ['HOLD SPACE', GOODS[g].bulk, 'per unit']] }));
    const hb = elx('div', 'fl-holdbar', sp.body); elx('span', 'mr-st', hb, 'HOLD'); const hold = elx('canvas', '', hb); const holdV = elx('span', 'mr-st b', hb, '');
    bindTip(hb, () => ({ title: 'THE HOLD', desc: 'What the fleet carries, shared by all its hulls. Fuel and missiles pack two to a unit.', rows: this.s.fleet.ships.map((q) => [q.name, CLASSES[q.cls].cargo, 'u'] as [string, number, string]) }));
    this.secEls = { held: hv, pips, cells, hold, holdV };
    R.append(sp.el); this.panels.push(sp);
    // clock strip
    const top = panel({ tone: 'gun', head: 12, foot: 12, side: 10, lamps: [], hazard: false, glands: 0, vents: false, guards: false, cls: 'fl-top' });
    const clk = elx('div', 'clk', top.body); const sol = elx('span', 'k7-t16', clk, ''); const t = elx('span', 'mr-st', clk, '');
    bindTip(clk, () => ({ title: 'ONE CLOCK', desc: 'The rock and the sector keep the same time: the base works on while the fleet flies.' }));
    const grp = elx('div', 'mr-grp', top.body); elx('span', 'mr-st', grp, 'SPEED');
    ['II', '1x', '2x', '3x'].forEach((l, i) => { const k = pkey(l, () => this.setSpeed(i), { w: 46, h: 30, lamp: i === 0 ? 'red' : 'green', sound: 'toggle' }); this.spdKeys.push(k); grp.append(k); });
    const g2 = elx('div', 'mr-grp', top.body); elx('span', 'mr-st', g2, 'BASE');
    const back = pkey('ROCK', () => this.close(), { w: 72, h: 30, lamp: 'amber', sound: 'back' }); bindTip(back, () => ({ title: 'BACK TO THE ROCK  (M)', desc: 'Return to the base. The fleet keeps flying its route.' })); g2.append(back);
    this.clk = { sol, t };
    R.append(top.el); this.panels.push(top);
    // node, fleet, log
    this.nodeP = panel({ title: 'NODE', tone: 'gun', lamps: ['amber', 'green'], cls: 'fl-node', serial: 'SURVEY' }); R.append(this.nodeP.el); this.panels.push(this.nodeP);
    this.fleetP = panel({ title: 'FLEET', tone: 'gun', lamps: ['green', 'amber'], cls: 'fl-fleet', serial: 'UNAA' }); R.append(this.fleetP.el); this.panels.push(this.fleetP);
    this.logP = panel({ title: 'LOG', tone: 'dark', lamps: ['amber'], cls: 'fl-log', head: 30, hazard: false }); R.append(this.logP.el); this.panels.push(this.logP);
    const help = panel({ tone: 'dark', head: 10, foot: 10, side: 8, lamps: [], hazard: false, glands: 0, vents: false, guards: false, cls: 'fl-help' });
    elx('span', 'mr-st', help.body, 'LMB SELECT · RMB TRAVEL · WASD / WHEEL CAMERA · SPACE PAUSE · M ROCK');
    R.append(help.el); this.panels.push(help);
    this.setSpeed(this.speed);
    this.refresh(true);
  }
  setSpeed(n: number) { this.speed = Math.max(0, Math.min(3, n)); this.spdKeys.forEach((k, i) => k.setOn(i === this.speed)); }
  select(n: number) {
    if (n === this.sel) return; this.sel = n; this.nodeKey = ''; uiSfx('select', 0.35); this.refresh();
    // a node picked under a side panel slides into the open middle of the screen
    const nd = this.s.nodes[n], v = new THREE.Vector3(nd.x * MS, 0, nd.z * MS).project(this.cam.cam), sx = (v.x + 1) / 2 * innerWidth;
    if (sx > innerWidth - 380) this.cam.lookAt(nd.x * MS - 12, this.cam.target.z);
    else if (sx < 330) this.cam.lookAt(nd.x * MS + 12, this.cam.target.z);
  }

  /** the panels from the sector's state (cheap: each part rebuilds only when its key changes) */
  private refresh(force = false) {
    if (!this.secEls) return;
    const s = this.s, f = s.fleet, E = this.secEls;
    const held = s.held();
    E.held.textContent = `${held}/${WIN_NODES}`;
    E.pips.forEach((p, i) => { p.className = i < held ? (held >= WIN_NODES ? 'won' : 'on') : ''; });
    E.cells.get('cr')!.textContent = String(Math.round(f.credits));
    for (const g of GOOD_IDS) { const c = E.cells.get(g); if (c) c.textContent = String(Math.floor(f.hold[g])); }
    const cap = s.holdCap(), used = s.holdUsed();
    ledBar(E.hold, 168, 8, cap ? used / cap : 0, used > cap * 0.9 ? '#ff6a4a' : '#f2c862', '#3a2c10', { segs: 24 });
    E.holdV.textContent = `${Math.round(used)}/${cap}`;
    const bt = this.sys.time();
    this.clk.sol.textContent = `SOL ${Math.floor(bt / 150) + 1}`; this.clk.t.textContent = `${mmss(bt % 150)} · ${this.speed ? SPEEDS[this.speed] + 'X' : 'PAUSED'}`;
    this.nodePanel(force); this.fleetPanel(force); this.logPanel(force);
  }
  private nodePanel(force: boolean) {
    const s = this.s, n = s.nodes[this.sel]; if (!n) return;
    const f = s.fleet, here = f.at === n.id && f.to < 0;
    const r = here ? null : s.routeTo(n.id);
    const merch = s.merchantAt(n.id);
    const key = [n.id, n.owner, n.garrison.length, n.garrison.map((q) => Math.round(q.hull ?? 0)).join(','), Math.ceil(n.siege), here, r ? `${Math.round(r.len)}|${r.fuel}` : '', merch.map((m) => m.id).join(','), f.hold.parts, f.credits > 0 ? Math.round(s.repairCost(false).dmg) : 0, f.to, s.contact ? 1 : 0, f.ships.length].join('|');
    if (!force && key === this.nodeKey) return; this.nodeKey = key;
    const P = this.nodeP, B = P.body; B.textContent = '';
    P.setTitle(n.kind === 'station' ? 'STATION' : n.kind === 'pirate' ? 'HOSTILE' : 'NODE');
    const hd = elx('div', 'hd', B);
    const pic = elx('div', 'pic fl-well', hd); pic.append(px(nodeIcon(NODE_MODEL[n.kind], 30), 2));
    const w = elx('div', '', hd); elx('span', 'k7-t16 nm', w, n.name); elx('div', 'mr-st', w, KIND_NAME[n.kind]);
    const own = elx('div', 'own', w);
    if (n.faction && n.kind === 'station') { own.append(badgeEl(n.faction, 1)); elx('span', 'mr-st', own, FACTIONS[n.faction].name); }
    else if (n.owner === 'player') { own.append(badgeEl('unaa', 1)); elx('span', 'mr-st fl-t', own, n.kind === 'home' ? 'HOME' : 'HELD · CLAIM BEACON'); }
    else if (n.owner === 'pirate') { own.append(badgeEl('pirate', 1)); elx('span', 'mr-st fl-r', own, 'RED THIRTEEN GROUND'); }
    else elx('span', 'mr-st fl-d', own, 'UNCLAIMED');
    if (n.siege > 0) elx('div', 'mr-st siege', B, `UNDER SIEGE · FALLS IN ${Math.ceil(n.siege)} S`);
    elx('div', 'desc', B, n.desc);
    const yl = Object.entries(n.yield);
    if (yl.length) {
      const y = elx('div', 'yl', B); elx('span', 'mr-st', y, n.owner === 'player' ? 'SHIPS HOME / MIN' : 'YIELD WHEN HELD');
      for (const [m, v] of yl) { const it = elx('span', 'y', y); it.append(px(goodIcon(MAT_GOOD[m], 20), 1)); elx('span', 'k7-t16', it, `+${v}`); }
    }
    // the pirates holding it
    const foes = n.garrison.length ? n.garrison : s.patrols.filter((p) => p.at === n.id && p.to < 0).flatMap((p) => p.ships);
    if (foes.length) {
      P.section('HOSTILES', `${foes.length} HULLS`);
      const g = elx('div', 'gar', B);
      for (const q of foes) {
        const row = elx('div', 's fl-well', g); row.append(px(shipIcon(q.cls, 30), 1, 'ic'));
        const t = elx('div', '', row); elx('span', 'k7-t16', t, q.name); elx('div', 'mr-st fl-d', t, CLASSES[q.cls].name);
        const hp = elx('canvas', '', row); const hf = (q.hull ?? CLASSES[q.cls].hull) / CLASSES[q.cls].hull; ledBar(hp, 50, 6, hf, hf > 0.6 ? '#7ee08a' : hf > 0.3 ? '#f2c862' : '#ff6a4a', '#1a1e22', { segs: 8 });
        bindTip(row, () => ({ title: q.name, sub: CLASSES[q.cls].name, desc: CLASSES[q.cls].desc, rows: [['HULL', Math.round(q.hull ?? CLASSES[q.cls].hull)]] }));
      }
    }
    // traders docked here
    if (merch.length) {
      P.section('TRAFFIC', `${merch.length} DOCKED`);
      for (const m of merch) {
        const row = elx('div', 'tr fl-well', B); row.append(px(shipIcon(m.cls, 30), 1, 'ic'));
        const t = elx('div', '', row); const nm = elx('div', '', t); nm.style.cssText = 'display:flex;gap:5px;align-items:center;min-width:0'; nm.append(badgeEl(m.faction, 1)); elx('span', 'k7-t16', nm, m.name.replace(CLASSES[m.cls].name.toUpperCase() + ' ', ''));
        elx('div', 'mr-st fl-d', t, `${CLASSES[m.cls].name} · ${CAPTAINS[m.captain]?.name ?? ''}`);
        bindTip(row, () => ({ title: m.name, sub: `${CLASSES[m.cls].name} · ${FACTIONS[m.faction].name}`, desc: CLASSES[m.cls].desc, rows: (Object.entries(m.cargo) as [GoodId, number][]).filter(([, v]) => v > 0).map(([g, v]) => [GOODS[g].name, v, GOODS[g].unit]) }));
        const ks = elx('div', 'ks', row);
        // HAIL from afar: the fleet flies there and hails on arrival (a dimmed key read as "cannot", not "not yet")
        const hail = pkey(here ? 'HAIL' : 'FLY + HAIL', () => { if (here) { this.trade({ k: 'merchant', id: m.id }); return; } const why = s.travel(n.id); if (why) { uiSfx('error', 0.4); return; } this.hailOnArrival = { node: n.id, id: m.id }; }, { h: 26, lamp: 'green', sound: 'select' });
        hail.setDisabled(!!s.contact); ks.append(hail);
        bindTip(hail, () => ({ title: 'HAIL', desc: here ? `Open a channel to ${m.name} and trade.` : `Fly to ${n.name} and hail ${m.name} on arrival.`, rows: r ? [['ROUTE', mmss(r.time)], ['FUEL', r.fuel, 'cells']] : undefined }));
        const raid = pkey('RAID', () => { const why = s.raid(m.id); if (why) { uiSfx('error', 0.4); return; } this.contactShown = null; }, { h: 26, lamp: 'red', tone: 'red', sound: 'switch' });
        raid.setDisabled(!here || !!s.contact); bindTip(raid, () => ({ title: 'RAID', desc: `Jump ${m.name}: it runs for the edge. Its cargo spills when it breaks. ${FACTIONS[m.faction].name} will not forget it.` })); ks.append(raid);
      }
    }
    // the route
    if (r) {
      const rt = elx('div', 'route fl-well', B);
      const c = (k: string, v: string, cls = '') => { const e = elx('div', 'c', rt); elx('span', 'mr-st', e, k); elx('span', 'k7-t16 ' + cls, e, v); };
      c('DISTANCE', `${Math.round(r.len)} AU`); c('TIME', r.path.length || f.to >= 0 ? mmss(r.time) : '-'); c('FUEL', `${r.fuel}/${Math.floor(f.hold.fuel)}`, r.fuel > f.hold.fuel ? 'fl-r' : '');
    }
    // actions
    const keys = elx('div', 'keys', B);
    const K = (l: string, fn: () => void, o: Parameters<typeof pkey>[2], tip?: TipContent, dis?: string | null) => { const k = pkey(l, fn, { h: 32, ...o }); if (dis) k.setDisabled(true); bindTip(k, () => (dis ? { title: l, status: [dis, 'bad'] } : tip ?? null)); keys.append(k); return k; };
    if (!here) {
      const why = !f.ships.length ? 'NO SHIPS' : s.contact ? 'DEAL WITH THE CONTACT FIRST' : r && r.fuel > f.hold.fuel ? 'NOT ENOUGH FUEL' : null;
      K('TRAVEL', () => this.travel(n.id), { lamp: 'green', sound: 'confirm', w: 100 }, { title: 'TRAVEL', desc: 'Plot the route and go. Pirates on the way stop the fleet.', rows: r ? [['TIME', mmss(r.time)], ['FUEL', r.fuel, 'cells']] : [] }, why);
    }
    if (here && (n.kind === 'station' || n.kind === 'home')) {
      const closed = n.faction && n.kind === 'station' && s.standing[n.faction] < -50 ? 'THEY WILL NOT DEAL WITH YOU' : null;
      K(n.kind === 'home' ? 'DOCK' : 'TRADE', () => this.trade(n.kind === 'home' ? { k: 'home' } : { k: 'station', node: n.id }), { lamp: 'green', sound: 'select', w: 96 }, { title: n.kind === 'home' ? 'DOCK AT THE ROCK' : 'TRADE', desc: n.kind === 'home' ? 'Load and unload with the base, refine fuel, print parts and missiles, repair, lay down a hull.' : 'Buy and sell with the station; its yard and repair dock.' }, closed);
    }
    if (n.kind === 'field' || n.kind === 'derelict') {
      const why = s.canClaim(n.id);
      if (n.owner !== 'player') K('CLAIM', () => { const e = s.claim(n.id); if (e) uiSfx('error', 0.4); else { fsfx('clamp', { vol: 0.6 }); fsfx('chime', { vol: 0.4 }); this.sys.persist(); this.refresh(true); } }, { lamp: 'amber', sound: 'confirm', w: 96 }, { title: 'CLAIM', desc: 'Plant a claim beacon: 3 parts. A held field ships its yield home every minute; pirates will come for it.' }, why);
    }
    if (here && n.kind === 'station') {
      const rc = s.repairCost(false);
      K('REPAIR', () => { if (s.repair(false)) uiSfx('error', 0.4); else { fsfx('servo', { vol: 0.5 }); fsfx('hull', { vol: 0.3 }); this.refresh(true); } }, { lamp: 'amber', sound: 'confirm', w: 96 }, { title: 'REPAIR DOCK', desc: 'Patch every hull back to full for credits.', rows: [['DAMAGE', Math.round(rc.dmg)], ['COST', rc.cr, 'CR']] }, rc.dmg <= 0 ? 'NOTHING TO REPAIR' : f.credits < rc.cr ? `NEEDS ${rc.cr} CR` : null);
    }
  }
  private fleetPanel(force: boolean) {
    const s = this.s, f = s.fleet, B = this.fleetP.body;
    const ids = f.ships.map((q) => q.id).join(',') + (f.building ? '|b' : '');
    if (force || ids !== this.fleetKey) {
      this.fleetKey = ids; B.textContent = ''; this.cards.clear();
      if (!f.ships.length) elx('div', 'mr-st fl-r', B, 'NO HULLS. LAY ONE DOWN AT THE ROCK.');
      for (const q of f.ships) { const c = shipCard(q.cls, q.name, { compact: true, onClick: () => { const p = this.view.fleetPos(); this.cam.lookAt(p.x, p.z); } }); this.cards.set(q.id, c); B.append(c.el); }
      if (f.building) {
        const sl = elx('div', 'slip fl-well', B); const t = elx('div', '', sl); elx('span', 'mr-st', t, `ON THE SLIP: ${CLASSES[f.building.cls].name}`); const cv = elx('canvas', '', t); cv.className = 'slipbar'; elx('span', 'mr-st b', sl, '');
      }
    }
    const status = f.to >= 0 ? `UNDER WAY → ${s.nodes[f.path.length ? f.path[f.path.length - 1] : f.to].name}` : s.contact ? `IN CONTACT · ${s.nodes[f.at].name}` : `${s.nodes[f.at].kind === 'station' || s.nodes[f.at].kind === 'home' ? 'DOCKED' : 'HOLDING'} · ${s.nodes[f.at].name}`;
    let mis = f.hold.missiles;
    for (const q of f.ships) {
      const c = this.cards.get(q.id); if (!c) continue;
      const take = Math.min(mis, CLASSES[q.cls].magazine); mis -= take;
      c.set({ hull: q.hull, maxHull: CLASSES[q.cls].hull, shield: q.shield, maxShield: CLASSES[q.cls].shield, missiles: take, magazine: CLASSES[q.cls].magazine, status, tone: s.contact ? 'bad' : f.to >= 0 ? 'warn' : 'ok' });
    }
    if (f.building) {
      const cv = B.querySelector('canvas.slipbar') as HTMLCanvasElement | null, v = B.querySelector('.slip > .mr-st.b') as HTMLElement | null;
      if (cv) ledBar(cv, 150, 7, 1 - f.building.t / f.building.total, '#f2c862', '#3a2c10', { segs: 18 });
      if (v) v.textContent = mmss(Math.max(0, f.building.t));
    }
  }
  private logPanel(force: boolean) {
    const s = this.s, k = s.log.length + '|' + (s.log[s.log.length - 1] ?? '');
    if (!force && k === this.logKey) return; this.logKey = k;
    const B = this.logP.body; B.textContent = '';
    // the sector's pulse: nodes held (teal) against Red Thirteen hulls out on patrol (red), sampled while the map is up
    const cv = elx('canvas', 'pulse', B) as HTMLCanvasElement; this.drawPulse(cv);
    bindTip(cv, () => ({ title: 'SECTOR PULSE', desc: 'Nodes held (teal) against Red Thirteen hulls out on patrol (red), over the time this map has been open.' }));
    for (const l of s.log.slice(-5)) {
      const row = elx('div', 'l', B), lamp = elx('i', 'lamp', row);
      lamp.style.background = /pirate|patrol|siege|raid|lost|red thirteen|corsair/i.test(l) ? '#ff5a3a' : /claim|beacon|held|yours/i.test(l) ? '#62e8d8' : /trade|sold|bought|credit|hull|yard/i.test(l) ? '#f2c862' : '#8e9190';
      elx('span', 'k7-t16', row, l);
    }
  }
  private pulse: [number, number][] = []; private pulseT = -1;
  private drawPulse(cv: HTMLCanvasElement) {
    const s = this.s, now = performance.now();
    if (now - this.pulseT > 3000) { this.pulseT = now; this.pulse.push([s.held(), s.patrols.reduce((t, p) => t + p.ships.length, 0)]); if (this.pulse.length > 72) this.pulse.shift(); }
    const W = 220, H = 30; cv.width = W; cv.height = H;
    const c = cv.getContext('2d')!; c.fillStyle = '#06080a'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#12181c'; for (let x = 0; x < W; x += 11) c.fillRect(x, 0, 1, H); for (let y = 0; y < H; y += 6) c.fillRect(0, y, W, 1);
    const n = this.pulse.length, dx = (W - 4) / 71;
    const line = (k: 0 | 1, max: number, col: string) => {
      c.fillStyle = col;
      for (let i = 0; i < n; i++) { const v = Math.min(max, this.pulse[i][k]), y = Math.round(H - 3 - (v / max) * (H - 6)), x = Math.round(2 + (72 - n + i) * dx); c.fillRect(x, y, Math.ceil(dx) + 1, 2); }
    };
    line(1, 12, '#ff5a3a'); line(0, 5, '#62e8d8');
  }

  // ---------------------------------------------------------------- actions
  travel(n: number) {
    const why = this.s.travel(n);
    if (why) { uiSfx('error', 0.4); this.flash(why); return; }
    fsfx('thrust', { vol: 0.5 }); fsfx('radio', { vol: 0.25 });
    this.view.route = this.s.fleet.path.slice();
    this.refresh(true);
  }
  private flash(t: string) { const tag = this.tagEls.get('n' + this.sel); if (tag) { showTip({ title: t }, tag); setTimeout(() => hideTip(tag), 1600); } }
  trade(t: TradeWith) {
    if (this.modal) this.closeModal();
    const s = this.s;
    if (t.k === 'merchant' && !s.merchants.find((m) => m.id === t.id && m.alive)) return;
    const tp = new TradePanel(this.sys, t, () => this.closeModal());
    this.modal = tp; fsfx('radio', { vol: 0.35 }); fsfx('clamp', { vol: 0.35 });
  }
  private closeModal() { this.modal?.dispose(); this.modal = null; hideTip(); this.refresh(true); }
  /** a contact: who stops the fleet, both sides, the odds, and the three ways out */
  private contactPanel(c: Contact) {
    const s = this.s, foes = s.enemyOf(c), mine = s.fleetSpecs();
    const merchant = c.k === 'merchant' ? s.merchants.find((m) => m.id === c.id) : null;
    const capId = merchant ? merchant.captain : 'pir_red', cap = CAPTAINS[capId];
    const fac = merchant ? merchant.faction : 'pirate';
    const p = panel({ title: c.k === 'merchant' ? 'RAID' : 'CONTACT', tone: 'red', lamps: ['red', 'amber'], cls: 'fl-contact', hazard: true, serial: c.k === 'garrison' ? 'GARRISON' : c.k === 'patrol' ? 'PATROL' : 'TRADER', stencil: s.nodes[s.fleet.at].name });
    p.body.append(faceEl(portrait(capId), fac, 3));
    const who = elx('div', 'fl-who', p.body);
    elx('span', 'k7-t16 nm', who, cap?.name ?? 'UNKNOWN');
    elx('span', 'mr-st', who, [cap?.title ?? '', FACTIONS[fac].name].filter((v, i, a) => v && a.findIndex((w) => w.toUpperCase() === v.toUpperCase()) === i).join(' · '));
    elx('span', 'k7-t16 say fl-well', who, `"${merchant ? cap?.raid : c.k === 'garrison' ? 'This rock is ours. Turn round or be scrap.' : cap?.line}"`);
    const vs = elx('div', 'fl-vs', p.body);
    const side = (list: typeof mine) => { const e = elx('div', 'side', vs); for (const q of list) { const cc = shipCard(q.cls, q.name, { compact: true }); const d = CLASSES[q.cls]; cc.set({ hull: q.hull ?? d.hull, maxHull: d.hull, shield: q.shield ?? d.shield, maxShield: d.shield, missiles: q.missiles ?? d.magazine, magazine: d.magazine, status: d.role }); e.append(cc.el); } return e; };
    side(mine); const mid = elx('div', 'mid', vs); elx('span', 'k7-t32', mid, 'VS'); side(foes);
    const wa = sideWorth(mine), wb = sideWorth(foes), k = wa / Math.max(1, wa + wb);
    const odds = elx('div', 'fl-odds fl-well', p.body); elx('span', 'mr-st', odds, 'ODDS');
    const cv = elx('canvas', '', odds); ledBar(cv, 300, 10, k, k > 0.58 ? '#7ee08a' : k > 0.45 ? '#f2c862' : '#ff6a4a', '#1a1e22', { segs: 30, marks: [0.5] });
    elx('span', 'k7-t16 ' + (k > 0.58 ? 'fl-g' : k > 0.45 ? 'fl-y' : 'fl-r'), odds, k > 0.66 ? 'FAVOURABLE' : k > 0.55 ? 'GOOD' : k > 0.45 ? 'EVEN' : k > 0.34 ? 'POOR' : 'GRIM');
    bindTip(odds, () => ({ title: 'ODDS', desc: 'Fighting worth: hull and shields, armour, guns and missiles, as each side stands now.', rows: [['YOURS', Math.round(wa)], ['THEIRS', Math.round(wb)]] }));
    const keys = elx('div', 'keys', p.body);
    const go = (manual: boolean) => { this.closeModal(); this.contactShown = null; fsfx('relay', { vol: 0.5 }); this.sys.fight(manual); };
    const k1 = pkey('COMMAND', () => go(true), { h: 38, w: 150, lamp: 'red', sound: 'confirm', tone: 'red', hazard: true }); bindTip(k1, () => ({ title: 'COMMAND THE BATTLE', desc: 'Fight it yourself: select, move, attack, salvo, retreat. Salvage drifts for the taking.' }));
    const k2 = pkey('AUTO-RESOLVE', () => go(false), { h: 38, w: 170, lamp: 'amber', sound: 'confirm' }); bindTip(k2, () => ({ title: 'AUTO-RESOLVE', desc: 'Let the captains fight it out. The stronger side usually wins; the field is swept for the winner.' }));
    const k3 = pkey(c.k === 'merchant' ? 'STAND DOWN' : 'WITHDRAW', () => { this.closeModal(); this.contactShown = null; if (c.k === 'merchant') s.contact = null; else s.withdraw(); fsfx('thrust', { vol: 0.4 }); this.refresh(true); }, { h: 38, w: 150, lamp: 'green', sound: 'back' });
    bindTip(k3, () => ({ title: c.k === 'merchant' ? 'STAND DOWN' : 'WITHDRAW', desc: c.k === 'merchant' ? 'Let the trader go.' : `Turn back to ${s.nodes[s.fleet.last].name} (the lane's fuel again).` }));
    keys.append(k1, k2, k3);
    const m = elx('div', 'fl-modal', document.body); m.append(p.el);
    pop(p.el, 0.6);
    this.modal = { el: m, dispose: () => { p.dispose(); m.remove(); } };
    fsfx('klaxon', { vol: 0.35, gap: 1 }); fsfx('static', { vol: 0.3 });
  }
  /** a fight's outcome over the map (the battle screen's loot panel already showed a commanded one's loot) */
  after(r: BattleResult, notes: string[], auto: boolean) {
    if (this.modal) this.closeModal();
    const won = r.winner === 0;
    const p = panel({ title: 'AFTER ACTION', tone: won ? 'gun' : 'red', lamps: won ? ['green', 'amber'] : ['red', 'red'], cls: 'fl-loot', serial: auto ? 'AUTO' : 'AAR', stencil: this.s.nodes[this.s.fleet.at].name, hazard: !won });
    const big = elx('div', 'big', p.body);
    elx('span', 'k7-t32' + (won ? '' : ' bad'), big, won ? (r.reason === 'escaped' ? 'THEY GOT AWAY' : 'VICTORY') : r.reason === 'retreat' ? 'WITHDRAWN' : r.winner === -1 ? 'STALEMATE' : 'DEFEAT');
    elx('span', 'mr-st', big, auto ? 'THE CAPTAINS FOUGHT IT OUT' : 'COMMANDED ACTION');
    const st = elx('div', 'stats', p.body);
    const cell = (k: string, v: string) => { const c = elx('div', 'c fl-well', st); elx('span', 'k7-t16', c, v); elx('span', 'mr-st', c, k); };
    cell('TIME', mmss(r.t)); cell('KILLS', String(r.kills)); cell('HULLS LOST', String(r.lost)); cell('BOUNTY', won ? `${r.loot.credits} CR` : '-');
    const goods = (Object.entries(r.loot.goods) as [GoodId, number][]).filter(([, v]) => v > 0);
    if (won && goods.length) {
      const gl = elx('div', 'goods fl-well', p.body);
      goods.forEach(([g, v], i) => { const it = elx('div', 'it', gl); it.append(px(goodIcon(g), 1)); elx('span', 'k7-t16', it, String(v)); elx('span', 'mr-st', it, GOODS[g].name); it.style.opacity = '0'; setTimeout(() => { it.style.opacity = '1'; pop(it, 0.7); }, 200 + i * 120); });
    }
    const nl = elx('div', 'notes', p.body); for (const t of notes) elx('div', 'k7-t16', nl, t);
    const keys = elx('div', 'keys', p.body); keys.style.cssText = 'display:flex;justify-content:center';
    keys.append(pkey('CONTINUE', () => this.closeModal(), { h: 36, w: 140, lamp: 'green', sound: 'confirm' }));
    const m = elx('div', 'fl-modal', document.body); m.append(p.el); pop(p.el, 0.5);
    this.modal = { el: m, dispose: () => { p.dispose(); m.remove(); } };
    fsfx(won ? 'sting' : 'dark', { vol: 0.5 });
    this.refresh(true);
  }
  private winPanel() {
    if (this.modal) return;
    const p = panel({ title: 'SECTOR HELD', tone: 'yellow', lamps: ['green', 'green'], cls: 'fl-loot fl-win', serial: 'UNAA', stencil: 'MERIDIAN · SECTOR 2031' });
    const big = elx('div', 'big', p.body); elx('span', 'k7-t32', big, `${WIN_NODES} NODES HELD`); elx('span', 'mr-st', big, 'THE SECTOR ANSWERS TO THE ROCK');
    elx('div', 'k7-t16', p.body, 'Claim beacons burn across the sector. The stations post Meridian\'s colours beside their own, and the Red Thirteen keep to the dark edge. The fleet flies on: hold what you have.').style.cssText = 'white-space:normal;line-height:18px;color:#e8e2c8';
    const keys = elx('div', 'keys', p.body); keys.style.cssText = 'display:flex;justify-content:center';
    keys.append(pkey('FLY ON', () => this.closeModal(), { h: 36, w: 140, lamp: 'green', sound: 'confirm' }));
    const m = elx('div', 'fl-modal', document.body); m.append(p.el); pop(p.el, 0.8);
    this.modal = { el: m, dispose: () => { p.dispose(); m.remove(); } };
  }
  private onEvent(e: SectorEvent) {
    if (!this.ready) return;
    switch (e.k) {
      case 'arrive': fsfx('beep', { vol: 0.3 }); if (this.s.fleet.to < 0 && !this.s.fleet.path.length) { this.view.route = []; this.select(e.node); } break;
      case 'depart': this.view.route = this.s.fleet.path.slice(); break;
      case 'claimed': fsfx('chime', { vol: 0.4 }); break;
      case 'won': setTimeout(() => this.winPanel(), 600); break;
      case 'built': fsfx('built', { vol: 0.5 }); break;
      case 'income': fsfx('feed', { vol: 0.2, gap: 1 }); break;
      default: break;
    }
    this.refresh();
  }
  close() {
    if (this.modal) return;
    uiSfx('back', 0.4);
    this.sys.mapClosed(this);
    this.engine.pop();
  }

  // ---------------------------------------------------------------- input
  private ground(x: number, y: number) { const r = this.cam.ray(x, y, this.ray), hit = new THREE.Vector3(); return r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit) ? hit : null; }
  private nodeAtScreen(x: number, y: number) { const g = this.ground(x, y); return g ? this.view.nodeAt(g.x, g.z) : -1; }
  project(v: THREE.Vector3) { const p = v.clone().project(this.cam.cam); return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight, on: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 }; }
  private bindInput() {
    const cv = this.engine.canvas;
    const live = () => this.engine.screen === this && this.ready && !this.modal;
    const down = (e: PointerEvent) => {
      if (!live() || e.target !== cv) return;
      const n = this.nodeAtScreen(e.clientX, e.clientY);
      if (e.button === 0 && n >= 0) this.select(n);
      if (e.button === 2 && n >= 0) { this.select(n); this.travel(n); }
    };
    const move = (e: PointerEvent) => {
      if (!live()) { this.view.hover = -1; return; }
      const n = e.target === cv ? this.nodeAtScreen(e.clientX, e.clientY) : -1;
      if (n !== this.view.hover) {
        this.view.hover = n;
        const s = this.s, f = s.fleet;
        this.view.preview = n >= 0 && !(f.at === n && f.to < 0) ? s.routeTo(n).path : [];
        if (n >= 0) {
          const nd = s.nodes[n], r = s.routeTo(n), here = f.at === n && f.to < 0;
          showTip({ title: nd.name, sub: KIND_NAME[nd.kind], rows: here ? [['THE FLEET', 'IS HERE']] : [['TIME', mmss(r.time)], ['FUEL', `${r.fuel} / ${Math.floor(f.hold.fuel)}`], ['HOPS', r.path.length]], hint: [['LMB', 'SELECT'], ['RMB', 'TRAVEL']] }, { x: e.clientX + 18, y: e.clientY + 12 });
          this.hoverTip = n; uiSfx('tick', 0.15);
        } else if (this.hoverTip >= 0) { hideTip(); this.hoverTip = -1; }
      }
    };
    const key = (e: KeyboardEvent) => {
      if (this.engine.screen !== this || !this.ready) return;
      if ((e.key === 'm' || e.key === 'M' || e.key === 'Escape') && !this.modal) { this.close(); return; }
      if (e.key === 'Escape' && this.modal && !this.s.contact) { this.closeModal(); return; }
      if (this.modal) return;
      if (e.key === ' ') { e.preventDefault(); this.setSpeed(this.speed ? 0 : 1); }
      else if (e.key === '[') this.setSpeed(this.speed - 1);
      else if (e.key === ']') this.setSpeed(this.speed + 1);
      else if (e.key === 'f' || e.key === 'F') { const p = this.view.fleetPos(); this.cam.lookAt(p.x, p.z); }
    };
    const ctx = (e: Event) => { if (this.engine.screen === this) e.preventDefault(); };
    cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('keydown', key); cv.addEventListener('contextmenu', ctx);
    this.off.push(() => { cv.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('keydown', key); cv.removeEventListener('contextmenu', ctx); });
  }

  // ---------------------------------------------------------------- frame
  update(dt: number) {
    if (!this.ready) return;
    const s = this.s;
    // the clock stops while a panel asks for a decision
    if (!this.modal) this.sys.tick(dt * SPEEDS[this.speed]);
    if (s.contact && !this.modal && !this.sys.fighting && this.engine.screen === this) { this.contactShown = s.contact; this.contactPanel(s.contact); }
    this.view.sync(dt);
    this.cam.update(dt, this.input);
    this.hudT += dt;
    if (this.hudT > 0.2) { this.hudT = 0; this.refresh(); }
    this.tagsTick();
    const h = this.hailOnArrival;
    if (h && s.fleet.to < 0 && s.fleet.at === h.node && !s.contact && !this.modal) {
      this.hailOnArrival = null;
      if (s.merchantAt(h.node).some((m) => m.id === h.id)) this.trade({ k: 'merchant', id: h.id });
    } else if (h && s.fleet.to < 0 && s.fleet.at !== h.node) this.hailOnArrival = null;
  }
  private tagsTick() {
    const s = this.s, seen = new Set<string>();
    const tag = (key: string, cls: string, at: THREE.Vector3, build: (e: HTMLDivElement) => void, sig: string) => {
      seen.add(key);
      let e = this.tagEls.get(key);
      if (!e) { e = elx('div', 'fl-tag', this.tags); this.tagEls.set(key, e); e.dataset.sig = ''; }
      const p = this.project(at);
      if (!p.on) { e.style.display = 'none'; return; }
      e.style.display = ''; e.style.left = Math.round(p.x) + 'px'; e.style.top = Math.round(p.y) + 'px';
      if (e.dataset.sig !== sig) { e.dataset.sig = sig; e.className = 'fl-tag ' + cls; e.textContent = ''; build(e); }
    };
    for (const n of s.nodes) {
      const foes = n.garrison.length + s.patrols.filter((p) => p.at === n.id && p.to < 0).reduce((t, p) => t + p.ships.length, 0);
      const cls = (n.owner === 'player' ? 'player' : n.owner === 'pirate' ? 'pirate' : n.kind === 'station' ? 'station' : '') + (this.sel === n.id ? ' sel' : '');
      tag('n' + n.id, cls, this.V.set(n.x * MS, 0, n.z * MS + 6.4), (e) => {
        const l = elx('i', 'lamp', e); l.style.background = l.style.color = n.owner === 'player' ? '#62e8d8' : n.owner === 'pirate' ? '#ff5a3a' : n.faction ? FACTIONS[n.faction].col : '#8e9190';
        if (n.kind === 'station' && n.faction) e.append(badgeEl(n.faction, 1));
        elx('span', 'k7-t16', e, n.name);
        if (foes) elx('span', 'mr-st fl-r', e, `${foes} HOSTILE`);
        if (n.siege > 0) elx('span', 'mr-st sg', e, `SIEGE ${Math.ceil(n.siege)}`);
      }, `${cls}|${foes}|${Math.ceil(n.siege)}`);
    }
    // the fleet
    const f = s.fleet;
    if (f.ships.length) {
      const fp = this.view.fleetPos(this.V.clone()); fp.y = 2; fp.z -= 3.2;
      const eta = f.to >= 0 ? s.routeTo(f.path.length ? f.path[f.path.length - 1] : f.to).time : 0;
      tag('fleet', 'ship me', fp, (e) => { elx('span', 'mr-st', e, `FLEET · ${f.ships.length} HULL${f.ships.length > 1 ? 'S' : ''}`); if (eta) elx('span', 'mr-st b', e, mmss(eta)); }, `${f.ships.length}|${Math.ceil(eta)}`);
    }
    for (const p of s.patrols) {
      const at = this.view.patrolPos(p.id, this.V); if (!at) continue; at.y = 2; at.z -= 2.4;
      tag('p' + p.id, 'ship foe', at, (e) => { e.append(badgeEl('pirate', 1)); elx('span', 'mr-st', e, `RED XIII PATROL · ${p.ships.length}`); }, String(p.ships.length));
    }
    for (const m of s.merchants) {
      if (!m.alive) continue;
      const at = this.view.merchantPos(m.id, this.V); if (!at) continue; at.y = 1.5; at.z -= 2;
      tag('m' + m.id, 'ship', at, (e) => { e.append(badgeEl(m.faction, 1)); elx('span', 'mr-st', e, m.name.split(' ').slice(-2).join(' ')); }, m.name);
    }
    for (const [k, e] of this.tagEls) if (!seen.has(k)) { e.remove(); this.tagEls.delete(k); }
    this.layoutTags();
  }
  /** tags never overlap each other, the panels or the window's edge: each tries its anchor, then above, below,
   *  left and right of it (the slot it held last frame first); a merchant's tag that fits nowhere shrinks to its
   *  badge, and when zoomed far out merchants show the badge only */
  private layoutTags() {
    const W = innerWidth, H = innerHeight, placed: DOMRect[] = [];
    const hit = (a: { l: number; t: number; r: number; b: number }) => a.l < 4 || a.t < 4 || a.r > W - 4 || a.b > H - 4 || placed.some((q) => a.l < q.right + 2 && a.r > q.left - 2 && a.t < q.bottom + 1 && a.b > q.top - 1);
    for (const p of document.querySelectorAll('.fl-hud .kp, .mr-hud .kp, .fl-modal')) { const r = (p as HTMLElement).getBoundingClientRect(); if (r.width && r.height) placed.push(r); }
    const order = [...this.tagEls.entries()].filter(([, e]) => e.style.display !== 'none').sort(([a], [b]) => 'nfpm'.indexOf(a[0]) - 'nfpm'.indexOf(b[0]));
    const far = this.cam.dist > 92;
    for (const [k, e] of order) {
      e.classList.toggle('mini', k[0] === 'm' && far);
      e.style.transform = 'none';
      const x0 = parseFloat(e.style.left), y0 = parseFloat(e.style.top), w = e.offsetWidth, h = e.offsetHeight, ship = e.classList.contains('ship');
      const bx = x0 - w / 2, by = ship ? y0 - h : y0;
      const cands = [[0, 0], [0, -h - 3], [0, h + 3], [w / 2 + 8, 0], [-w / 2 - 8, 0], [0, -2 * h - 6], [0, 2 * h + 6]];
      const prev = this.tagSlot.get(k) ?? 0, tryOrder = [prev, ...cands.keys()].filter((v, i, a) => a.indexOf(v) === i);
      let pick = -1;
      for (const i of tryOrder) { const [dx, dy] = cands[i]; const l = bx + dx, t = by + dy; if (!hit({ l, t, r: l + w, b: t + h })) { pick = i; break; } }
      if (pick < 0 && k[0] === 'm' && !e.classList.contains('mini')) { e.classList.add('mini'); pick = 0; }
      if (pick < 0) pick = 0;
      this.tagSlot.set(k, pick);
      const [dx, dy] = cands[pick], l = Math.round(Math.max(4, Math.min(W - w - 4, bx + dx))), t = Math.round(Math.max(4, Math.min(H - h - 4, by + dy)));
      e.style.left = l + 'px'; e.style.top = t + 'px';
      placed.push(new DOMRect(l, t, w, h));
    }
  }

  render(post: Post, t: number) {
    resetGrade(post.grade);
    post.grade.bloom = 0.6; post.grade.sat = 1.05; post.grade.vig = 0.4;
    post.U.uFade.value = this.ready ? 0 : 1; (post.U.uFadeCol.value as THREE.Color).setRGB(0, 0, 0);
    post.render(this.view.scene, this.cam.cam, undefined, t);
  }
  resize(w: number, h: number) { this.cam.cam.aspect = w / h; this.cam.cam.updateProjectionMatrix(); }
  suspend() { this.root.style.display = 'none'; this.tags.style.display = 'none'; if (this.modal) this.modal.el.style.display = 'none'; hideTip(); bed('drone', false); }
  resume() { this.root.style.display = ''; this.tags.style.display = ''; if (this.modal) this.modal.el.style.display = ''; bed('drone', true, 0.14); this.refresh(true); }
  dispose() {
    for (const f of this.off) f();
    this.modal?.dispose(); this.modal = null;
    for (const p of this.panels) p.dispose();
    this.root.remove(); this.tags.remove(); hideTip();
    bed('drone', false); bed('radio', false);
    this.view.dispose();
    this.sys.mapClosed(this);
    void worth;
  }
}
