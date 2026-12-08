// MERIDIAN's fleet system (V9 section 3, round 4): binds the sector (starmap/sector.ts) to the running base through
// the hooks only (src/space/hooks.ts) and opens the fleet's screens over it.
//   - One clock: the sector advances by the base's own time (hooks.base.time()); while the star map or a battle is on
//     top, those screens run the base through hooks.base.tick(dt), so the rock and the sector never drift apart.
//   - Save: the sector rides in flags.sector of meridian.save1, beside flags.base (written every 10 s of game time and
//     after every fight, trade and claim); a new mission starts a new sector.
//   - Held fields ship their yield home once a minute (hooks.base.give); contacts, sieges, losses, claims and new
//     hulls are toasted on the base screen and logged on the star map.
//   - Hooks: fleet (ships, build), starmap (bodies, open), battle (start: a raid on the rock), trade (offers from the
//     merchants docked at the rock).
// QA (space.html with ?crew=...): &fleet=map|trade|contact|battle|loot|eval, &fnode=<n> (the fleet's node), &bt=<sec>
// (a battle fought that long before the first frame). window.__fleet: { sys, sector, open, trade, battle, evalBattles }.
import type { Engine } from '../../app/engine';
import type { Input } from '../../app/input';
import { toast } from '../../ui/kit';
import { hooks, useHook, type BaseApi, type StarBody, type TradeOffer } from '../hooks';
import { readSave, writeSave } from '../save';
import { Sector, WIN_NODES, SIEGE_T, type Contact, type SectorEvent, type SectorSave, type SNode } from '../starmap/sector';
import { autoResolve, type BattleResult, type BattleSpec, type ShipSpec } from '../battle/sim';
import { evalBattles } from '../battle/eval';
import { CLASSES, GOODS, type ClassId, type GoodId } from './data';
import { registerCaptains } from './captains';
import { FLEET_PROGRESS } from '../data/goals';
import { fsfx } from './audio';
import type { Backdrop } from '../battle/view';

export type TradeWith = { k: 'station'; node: number } | { k: 'merchant'; id: number } | { k: 'home' };
type Mat = 'ore' | 'ice' | 'carbon';

export class FleetSystem {
  sector: Sector | null = null;
  /** a commanded battle is being set up or fought */
  fighting = false;
  private base: BaseApi | null = null;
  private lastT = 0;
  private saveT = 0;
  private incomeAcc: Partial<Record<Mat, number>> = {};
  private incomeT = 0;
  private listeners = new Set<(e: SectorEvent) => void>();
  /** the fleet's screens open over the base (the star map, a battle) */
  readonly mine = new Set<object>();
  private qaDone = false;

  constructor(readonly engine: Engine, readonly input: Input) {
    registerCaptains();
    const loop = () => { requestAnimationFrame(loop); try { this.frame(); } catch (e) { console.error('fleet', e); } };
    requestAnimationFrame(loop);
    // the progression's sector goals (data/goals.ts) read the bound sector
    FLEET_PROGRESS.get = (w) => { const s = this.sector; if (!s) return 0; return w === 'held' ? s.held() : w === 'ships' ? s.fleet.ships.length : s.stats[w] ?? 0; };
    useHook('fleet', {
      ships: () => (this.sector?.fleet.ships ?? []).map((s) => ({ id: s.id, name: s.name, hull: s.hull, crew: [] })),
      build: (kind) => {
        const s = this.sector, c = kind as ClassId; if (!s || !CLASSES[c]?.build) return null;
        if (s.canLayDown(c) || !this.base?.canPay(CLASSES[c].build!.cost)) return null;
        this.base.pay(CLASSES[c].build!.cost); s.layDown(c); this.persist();
        return { id: 'slip', name: CLASSES[c].name, hull: CLASSES[c].hull, crew: [] };
      },
    });
    useHook('starmap', {
      bodies: () => (this.sector?.nodes ?? []).map((n): StarBody => ({ id: String(n.id), name: n.name, kind: n.kind === 'station' ? 'station' : n.kind === 'derelict' ? 'derelict' : n.kind === 'pirate' ? 'station' : 'asteroid', pos: [n.x, n.z] })),
      open: () => this.open(),
    });
    useHook('battle', {
      // a raid on the rock: whatever the fleet has at home meets it, fought blind
      start: async (enemy: string) => {
        const s = this.sector; if (!s) return { crewLost: [], cost: {} };
        const foes: ShipSpec[] = (enemy === 'heavy' ? ['raider', 'marauder', 'raider'] : ['raider', 'raider']).map((c) => s.pirateSpec(c as ClassId));
        const home = s.fleet.at === 0 && s.fleet.to < 0 ? s.fleetSpecs() : [];
        if (!home.length) return { crewLost: [], cost: { ore: 40, carbon: 15 } };
        const r = autoResolve({ seed: (s.seed ^ Math.floor(s.t)) >>> 0, a: home, b: foes, kind: 'pirates', where: 'MERIDIAN ROCK' });
        s.applyBattle({ k: 'patrol', id: -1 }, r); this.persist();
        return { crewLost: [], cost: r.winner === 0 ? {} : { ore: 40, carbon: 15 } };
      },
    });
    useHook('trade', {
      offers: () => this.offers(),
      accept: (o) => { const b = this.base; if (!b || !b.canPay(o.give)) return false; b.pay(o.give); for (const [m, n] of Object.entries(o.get)) b.give(m as Mat, n ?? 0); fsfx('feed', { vol: 0.4 }); return true; },
    });
    const W = window as unknown as Record<string, unknown>;
    W.__fleet = { sys: this, get sector() { return (W.__fleet as { sys: FleetSystem }).sys.sector; }, open: () => this.open(), trade: (t: TradeWith) => this.trade(t), battle: (manual = true) => this.fight(manual), evalBattles, autoResolve };
  }

  // ---------------------------------------------------------------- binding to the base
  /** the sector for the running base (loaded from the save, or new) */
  private bind(): Sector | null {
    const b = hooks.base;
    if (b !== this.base) {
      this.base = b; this.sector = null; this.qaDone = false;
      if (b) {
        const d = readSave()?.flags.sector as SectorSave | undefined;
        this.sector = d && d.v === 1 && d.seed === b.seed ? Sector.load(d) : Sector.create(b.seed);
        this.lastT = b.time();
        this.sector.events.length = 0;
      }
    }
    return this.sector;
  }
  private frame() {
    const s = this.bind(), b = this.base; if (!s || !b) return;
    const now = b.time(), dt = now - this.lastT; this.lastT = now;
    if (dt > 0 && dt < 30 && !b.lost?.()) s.update(dt);
    for (const e of s.events.splice(0)) this.handle(e);
    this.incomeT += Math.max(0, dt);
    if (this.incomeT > 1.5 && Object.keys(this.incomeAcc).length) { this.flushIncome(); }
    this.saveT += Math.max(0, dt);
    if (this.saveT > 10) { this.saveT = 0; this.persist(); }
    // the mission is lost: the base's own panel has to show
    if (b.lost?.() && this.onTop()) this.closeAll();
    if (!this.qaDone) this.qa();
  }
  /** true while one of the fleet's screens is on top of the base */
  onTop() { return !!this.engine.screen && this.mine.has(this.engine.screen); }
  closeAll() { let n = 8; while (this.onTop() && n-- > 0) this.engine.pop(); }
  on(f: (e: SectorEvent) => void) { this.listeners.add(f); return () => this.listeners.delete(f); }
  /** the base's clock (s) */
  time() { return this.base?.time() ?? 0; }
  /** advance the world (the base, and through its clock the sector) while a fleet screen is on top */
  tick(dt: number) { if (dt > 0) this.base?.tick?.(dt); }

  private handle(e: SectorEvent) {
    const s = this.sector!, base = this.base, mapUp = this.onTop(), N = (i: number) => s.nodes[i].name;
    switch (e.k) {
      case 'income': for (const [m, n] of Object.entries(e.y) as [Mat, number][]) { base?.give(m, n); this.incomeAcc[m] = (this.incomeAcc[m] ?? 0) + n; } this.incomeT = 0; break;
      case 'contact': {
        const who = e.c.k === 'merchant' ? 'a trader' : 'Red Thirteen pirates';
        if (!mapUp) toast(`<b>CONTACT</b> at ${N(s.fleet.at)}: ${who} stop the fleet. <b>M</b> opens the star map.`, 'warn', 7000);
        fsfx('klaxon', { vol: 0.45, gap: 2 }); fsfx('radio', { vol: 0.4 });
        break;
      }
      case 'siege': if (!mapUp) toast(`<b>${N(e.node)}</b> is under siege: ${SIEGE_T} s to relieve it.`, 'warn', 6000); fsfx('klaxon', { vol: 0.3, gap: 2 }); break;
      case 'lost': if (!mapUp) toast(`<b>${N(e.node)}</b> fell to the pirates.`, 'warn', 6000); fsfx('dark', { vol: 0.5, gap: 1 }); break;
      case 'claimed': if (!mapUp) toast(`A claim beacon burns at <b>${N(e.node)}</b>. Held: ${s.held()} / 5.`, 'good', 5000); this.persist(); break;
      case 'built': if (!mapUp) toast(`<b>${e.name}</b> (${CLASSES[e.cls].name}) launches from the rock's slip.`, 'good', 5000); fsfx('built', { vol: 0.5 }); this.persist(); break;
      case 'won': toast('<b>FIVE NODES HELD.</b> The sector answers to Meridian.', 'story', 9000); fsfx('sting', { vol: 0.7 }); this.persist(); break;
      case 'patrol': if (!mapUp) toast('A Red Thirteen patrol leaves Corsair Rock.', 'info', 4000); break;
      case 'nofuel': toast(`The fleet is out of fuel at <b>${N(e.node)}</b>.`, 'warn', 5000); break;
      case 'arrive': if (!mapUp && s.nodes[e.node].kind === 'station') toast(`The fleet docks at <b>${N(e.node)}</b>.`, 'info', 3000); break;
      default: break;
    }
    for (const f of this.listeners) f(e);
  }
  private flushIncome() {
    const a = this.incomeAcc; this.incomeAcc = {};
    if (this.onTop()) return;
    const parts = Object.entries(a).map(([m, n]) => `+${n} ${m.toUpperCase()}`).join(', ');
    toast(`Claims ship home: <b>${parts}</b>.`, 'good', 3500);
  }
  persist() {
    const s = this.sector, b = this.base; if (!s || !b) return;
    const sv = readSave(); if (!sv || sv.seed !== b.seed) return;
    writeSave({ ...sv, saved: Date.now(), flags: { ...sv.flags, sector: s.save() } });
  }

  // ---------------------------------------------------------------- screens
  private mapScreen: { trade(t: TradeWith): void; after(r: BattleResult, notes: string[], auto: boolean): void } | null = null;
  open() {
    const s = this.bind(); if (!s || this.onTop() || this.base?.lost?.()) return;
    s.stats.seen = (s.stats.seen ?? 0) + 1;
    void import('../starmap/screen').then(({ StarmapScreen }) => {
      if (this.onTop()) return;
      const m = new StarmapScreen(this.engine, this.input, this);
      this.mine.add(m); this.mapScreen = m;
      this.engine.push(m);
    });
  }
  mapClosed(m: object) { this.mine.delete(m); if (this.mapScreen === m) this.mapScreen = null; this.persist(); }
  trade(t: TradeWith) { if (!this.mapScreen) { this.open(); this.whenMap(() => this.mapScreen?.trade(t)); } else this.mapScreen.trade(t); }
  /** the place a fight happens at, for the backdrop */
  where(n: SNode): Backdrop { return n.kind === 'home' ? 'home' : n.kind === 'station' ? 'station' : n.kind === 'pirate' ? 'pirate' : n.kind === 'derelict' ? 'derelict' : 'field'; }
  spec(c: Contact): BattleSpec {
    const s = this.sector!;
    return { seed: (s.seed ^ Math.floor(s.t * 10)) >>> 0, a: s.fleetSpecs(), b: s.enemyOf(c).map((q) => ({ ...q })), kind: c.k === 'merchant' ? 'raid' : 'pirates', where: s.nodes[s.fleet.at].name };
  }
  /** resolve the contact: command the battle (a screen over the map) or let it fight out blind */
  fight(manual: boolean, qa: { ff?: number; auto?: boolean; spec?: BattleSpec } = {}) {
    const s = this.sector; if (!s) return;
    const c = s.contact; if (!c && !qa.spec) return;
    const spec = qa.spec ?? this.spec(c!);
    const done = (r: BattleResult, auto: boolean) => {
      this.fighting = false;
      const notes = c ? this.after(c, r) : [];
      this.mapScreen?.after(r, notes, auto);
    };
    if (!manual) { const r = autoResolve(spec); done(r, true); return; }
    this.fighting = true;
    void import('../battle/screen').then(({ BattleScreen }) => {
      const n = s.nodes[s.fleet.at];
      const scr = new BattleScreen(this.engine, this.input, spec, { where: this.where(n), place: n.name, tick: (dt) => this.tick(dt), onDone: (r) => { this.mine.delete(scr); done(r, false); }, ff: qa.ff, auto: qa.auto });
      this.mine.add(scr);
      this.engine.push(scr);
      (window as unknown as Record<string, unknown>).__battle = scr;
    });
  }
  /** a fight's result into the sector: damage, losses, loot, the enemy's fate; a beaten fleet limps home */
  after(c: Contact, r: BattleResult): string[] {
    const s = this.sector!;
    const notes = s.applyBattle(c, r);
    if (r.winner !== 0 && s.fleet.ships.length) { s.retreatHome(); notes.push('The fleet turns for home.'); }
    this.persist();
    return notes;
  }

  // ---------------------------------------------------------------- trade hook
  /** what the merchants docked at the rock will swap for rock materials */
  private offers(): TradeOffer[] {
    const s = this.sector; if (!s) return [];
    const out: TradeOffer[] = [];
    for (const m of s.merchantAt(0)) {
      for (const g of ['ore', 'ice', 'carbon'] as Mat[]) {
        const have = m.cargo[g] ?? 0; if (have < 10) continue;
        const other = (['ore', 'ice', 'carbon'] as Mat[]).find((x) => x !== g && (m.cargo[x] ?? 0) < 10) ?? (g === 'ore' ? 'carbon' : 'ore');
        const n = Math.min(30, have), k = GOODS[g].price / GOODS[other].price;
        out.push({ from: m.name, get: { [g]: n }, give: { [other]: Math.ceil(n * k * 1.15) } });
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- QA routes
  private qa() {
    const P = new URLSearchParams(location.search), want = P.get('fleet');
    if (!want) { this.qaDone = true; return; }
    const s = this.sector, b = this.base; if (!s || !b) return;
    if (b.time() < 0.5 && !P.get('ff')) return;
    this.qaDone = true;
    setTimeout(() => this.runQa(want, P), 1200);
  }
  /** QA: run once the star map is up and drawn */
  private whenMap(fn: () => void) { const iv = setInterval(() => { const m = this.mapScreen as unknown as { ready?: boolean } | null; if (m?.ready) { clearInterval(iv); setTimeout(fn, 600); } }, 200); }
  private runQa(want: string, P: URLSearchParams) {
    const s = this.sector!, f = s.fleet;
    const give = (g: GoodId, n: number) => { f.hold[g] = n; };
    const three = () => {
      if (f.ships.length < 3) { f.ships.push({ id: 'f' + s.nid++, cls: 'frigate', name: 'HALBERD', hull: CLASSES.frigate.hull, shield: CLASSES.frigate.shield }); f.ships.push({ id: 'f' + s.nid++, cls: 'cutter', name: 'LANTERN', hull: CLASSES.cutter.hull, shield: CLASSES.cutter.shield }); }
      give('missiles', 24); give('fuel', 160);
    };
    if (P.has('fnode')) { f.at = Number(P.get('fnode')); f.to = -1; f.path = []; }
    if (want === 'map') { this.open(); return; }
    if (want === 'trade') {
      three(); f.at = Number(P.get('fnode') ?? 3); f.to = -1; give('ore', 60); give('ice', 30); give('salvage', 12); f.credits = 1240;
      this.open(); this.whenMap(() => this.mapScreen?.trade(s.nodes[f.at].kind === 'home' ? { k: 'home' } : { k: 'station', node: f.at }));
      return;
    }
    if (want === 'contact') { three(); f.at = Number(P.get('fnode') ?? 4); f.to = -1; s.checkContact(); this.open(); return; }
    if (want === 'battle' || want === 'loot') {
      three(); f.at = Number(P.get('fnode') ?? 7); f.to = -1;
      const n = s.nodes[f.at];
      n.garrison = (['raider', 'marauder', 'raider'] as ClassId[]).map((c) => s.pirateSpec(c));
      s.contact = { k: 'garrison', node: n.id };
      this.open();
      this.whenMap(() => this.fight(true, { ff: Number(P.get('bt') ?? (want === 'loot' ? 240 : 20)), auto: true }));
      return;
    }
    // the campaign played out by auto-resolve: the nearest fields cleared and claimed until five nodes are held (the
    // sector then wins on its own clock and the flow opens the win screen)
    if (want === 'win') {
      const order = s.nodes.filter((n) => (n.kind === 'field' || n.kind === 'derelict') && n.owner !== 'player').sort((a, b) => s.path(0, a.id).length - s.path(0, b.id).length);
      for (const n of order) {
        if (s.held() >= WIN_NODES) break;
        for (let k = 0; k < 3 && n.garrison.length; k++) { three(); f.at = n.id; f.to = -1; f.path = []; const c: Contact = { k: 'garrison', node: n.id }; s.contact = c; s.applyBattle(c, autoResolve(this.spec(c))); }
        three(); f.at = n.id; f.to = -1; f.path = []; if (f.hold.parts < 3) give('parts', 9);
        s.claim(n.id);
      }
      f.at = 0; f.to = -1; f.path = []; this.persist();
      return;
    }
    if (want === 'eval') { const r = evalBattles(20); (window as unknown as Record<string, unknown>).__eval = r; console.log('fleet eval', JSON.stringify(r.summary)); console.table(r.rows); }
  }
}

let sys: FleetSystem | null = null;
/** called once by the MERIDIAN flow (src/space/flow.ts): the fleet plugs into the hooks */
export function installFleet(engine: Engine, input: Input) { return (sys ??= new FleetSystem(engine, input)); }
