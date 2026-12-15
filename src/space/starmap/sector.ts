// The sector (V9 section 3, pure and saved): 12 nodes on a lane graph round the home rock: three trade stations, six
// asteroid fields, a derelict boneyard and the Red Thirteen's rock. The fleet (up to 3 hulls) travels the lanes (time
// and fuel per lane), trades, raids, fights and claims; three merchant classes roam between the stations carrying
// goods; pirate patrols spawn from their rock, hunt merchants and lay siege to what you hold. Holding five nodes wins.
//   Sector.create(seed) / Sector.load(save) / s.save()     the whole state as plain JSON (flags.sector)
//   s.update(dt)          one clock with the base (the fleet system feeds it the base's dt)
//   s.travel(node)        plot a route and go (null, or why not);  s.routeTo(node)  the plan (path, time, fuel)
//   s.contact             a pending encounter at the fleet's node (the starmap's CONTACT panel resolves it)
//   s.applyBattle(...)    a battle's result: hulls, losses, loot, the enemy's fate, standing
//   s.claim(node)         plant a claim beacon on a cleared field or the boneyard (3 parts)
//   s.events              what happened (the starmap and the base toast them), drained by the reader
import { CLASSES, GOODS, GOOD_IDS, MERCHANT_CLASSES, SHIP_NAMES, MAX_FLEET, worth, type ClassId, type Faction, type GoodId } from '../fleet/data';
import { MERCHANT_CAPTAINS } from '../fleet/captains';
import { newMarket, tickMarket, merchantVisit, type Market } from '../trade/market';
import type { ShipSpec, BattleResult } from '../battle/sim';

export type NodeKind = 'home' | 'station' | 'field' | 'derelict' | 'pirate';
export type Owner = 'player' | 'pirate' | 'neutral';
export type Yield = Partial<Record<'ore' | 'ice' | 'carbon', number>>;
export interface SNode {
  id: number; name: string; kind: NodeKind; x: number; z: number;
  owner: Owner; faction: Faction | null;
  /** what a held field sends home per minute */
  yield: Yield;
  /** hostile ships parked here */
  garrison: ShipSpec[];
  market: Market | null; yard: boolean;
  /** seconds left before a besieging patrol takes it */
  siege: number; siegeBy: number;
  desc: string;
}
export interface Lane { a: number; b: number; len: number }
export interface Merchant {
  id: number; cls: ClassId; faction: Faction; name: string; captain: string;
  cargo: Partial<Record<GoodId, number>>; credits: number; hull: number;
  at: number; to: number; prog: number; path: number[]; wait: number; alive: boolean; respawn: number;
}
export interface Patrol { id: number; ships: ShipSpec[]; at: number; to: number; prog: number; path: number[]; target: number; wait: number; home: boolean }
export interface FShip { id: string; cls: ClassId; name: string; hull: number; shield: number }
export interface FleetState {
  ships: FShip[]; at: number; to: number; prog: number; path: number[]; last: number;
  credits: number; hold: Record<GoodId, number>;
  building: { cls: ClassId; t: number; total: number } | null;
}
export type Contact = { k: 'patrol'; id: number } | { k: 'garrison'; node: number } | { k: 'merchant'; id: number };
export type SectorEvent =
  | { k: 'arrive'; node: number } | { k: 'depart'; node: number; to: number }
  | { k: 'contact'; c: Contact } | { k: 'siege'; node: number } | { k: 'lost'; node: number } | { k: 'claimed'; node: number }
  | { k: 'income'; node: number; y: Yield } | { k: 'merchantLost'; id: number; node: number } | { k: 'patrol'; id: number }
  | { k: 'built'; name: string; cls: ClassId } | { k: 'won' } | { k: 'nofuel'; node: number } | { k: 'baseFallen' };
export interface SectorSave { v: 1; seed: number; t: number; nid: number; nodes: SNode[]; lanes: Lane[]; merchants: Merchant[]; patrols: Patrol[]; fleet: FleetState; standing: Record<Faction, number>; contact: Contact | null; won: boolean; spawnT: number; incomeT: number; log: string[]; stats?: SectorStats; heat?: number }
/** the campaign's tallies (the ending's MISSION REPORT, the fleet goals) */
export interface SectorStats { battles: number; won: number; kills: number; hullsLost: number; claims: number; trades: number; seen: number }

export const WIN_NODES = 5;
/** how long a claim beacon holds out under siege before the field falls (s) */
export const SIEGE_T = 300;
const TEMPLATE: { name: string; kind: NodeKind; x: number; z: number; faction?: Faction; yard?: boolean; yield?: Yield; desc: string }[] = [
  { name: 'MERIDIAN ROCK', kind: 'home', x: 110, z: 330, faction: 'unaa', desc: 'Home: asteroid 2031-RQ, the base dug into it. Load and unload cargo, refine fuel from ice, print parts, repair and lay down new hulls.' },
  { name: 'CINDER FIELD', kind: 'field', x: 255, z: 165, yield: { ore: 10, carbon: 2 }, desc: 'Iron-rich rubble. A claim beacon here ships ore home every minute.' },
  { name: 'RIME BELT', kind: 'field', x: 265, z: 485, yield: { ice: 12 }, desc: 'Dirty ice boulders drifting in a slow band. Held, it feeds the base water and fuel.' },
  { name: 'KESTREL STATION', kind: 'station', x: 430, z: 315, faction: 'kessler', yard: true, desc: 'Kessler Combine\'s ore exchange and yard. Pays well for ore and carbon; machine parts are cheap. Builds hulls.' },
  { name: 'THE ANVIL', kind: 'field', x: 575, z: 120, yield: { ore: 14 }, desc: 'A cluster of dense metal rocks: the richest ore in the sector, and the pirates know it.' },
  { name: 'THE BONEYARD', kind: 'derelict', x: 560, z: 535, yield: { carbon: 4, ore: 4 }, desc: 'Wrecks from an old convoy fight, picked over by scavengers. Held, it yields scrap; claimed, a hoard of salvage.' },
  { name: 'HALCYON DEPOT', kind: 'station', x: 715, z: 355, faction: 'halcyon', desc: 'Halcyon Waterworks\' fuel depot. Thirsty for ice; the cheapest fuel cells in the sector.' },
  { name: 'GLASS SHOALS', kind: 'field', x: 790, z: 150, yield: { ice: 8, carbon: 6 }, desc: 'Glassy carbon shards and ice. Contested ground between the depot and the pirates.' },
  { name: 'SOOT DRIFT', kind: 'field', x: 845, z: 565, yield: { carbon: 12 }, desc: 'Black carbon dust and lumps. Carbon is dear: hold it and the base never runs short.' },
  { name: 'FREEPORT TALLIS', kind: 'station', x: 960, z: 290, faction: 'guild', yard: true, desc: 'The Free Traders Guild\'s free port: missiles, parts, and the best salvage prices. Its yard builds hulls.' },
  { name: 'VANTA REACH', kind: 'field', x: 1075, z: 500, yield: { ore: 8, carbon: 6 }, desc: 'Dark rocks at the sector\'s edge, deep in pirate space.' },
  { name: 'CORSAIR ROCK', kind: 'pirate', x: 1150, z: 205, desc: 'The Red Thirteen\'s gutted rock: a gantry, a dock and their guns. Break it and the raids stop.' },
];
const LANES: [number, number][] = [[0, 1], [0, 2], [0, 3], [1, 3], [1, 4], [2, 3], [2, 5], [3, 4], [3, 6], [4, 7], [5, 6], [5, 8], [6, 7], [6, 9], [7, 9], [7, 11], [8, 9], [8, 10], [9, 10], [9, 11], [10, 11]];
/** the pirates holding nodes at the start */
const GARRISON: Record<number, ClassId[]> = { 4: ['raider', 'raider'], 5: ['raider', 'raider'], 7: ['raider', 'raider', 'marauder'], 8: ['raider', 'marauder'], 10: ['raider', 'marauder', 'raider'], 11: ['marauder', 'raider', 'marauder', 'raider', 'raider', 'marauder'] };

function mulberry(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Sector {
  seed = 1; t = 0; nid = 1;
  nodes: SNode[] = []; lanes: Lane[] = []; merchants: Merchant[] = []; patrols: Patrol[] = [];
  fleet!: FleetState;
  stats: SectorStats = { battles: 0, won: 0, kills: 0, hullsLost: 0, claims: 0, trades: 0, seen: 0 };
  standing: Record<Faction, number> = { unaa: 100, kessler: 10, halcyon: 10, guild: 10, pirate: -100 };
  contact: Contact | null = null;
  won = false;
  events: SectorEvent[] = [];
  log: string[] = [];
  private spawnT = 140; private incomeT = 0;
  /** the Red Thirteen's attention (s): it runs only once the fleet is in the sector (the star map opened or the fleet
   *  away from the rock), so the rock's first hour of digging does not wake six-hull patrols; patrol count and size
   *  grow with it (balance runs: a lone cutter beats one raider 12/12 and loses to two 0/12) */
  heat = 0;
  private rnd: () => number = Math.random;

  static create(seed: number): Sector {
    const s = new Sector(); s.seed = seed; s.rnd = mulberry(seed ^ 0x5eed);
    const r = s.rnd;
    s.nodes = TEMPLATE.map((n, i) => ({
      id: i, name: n.name, kind: n.kind, x: n.x + (i ? (r() - 0.5) * 40 : 0), z: n.z + (i ? (r() - 0.5) * 40 : 0),
      owner: n.kind === 'home' ? 'player' : n.kind === 'pirate' ? 'pirate' : 'neutral', faction: n.faction ?? (n.kind === 'pirate' ? 'pirate' : null),
      yield: n.yield ?? {}, garrison: [], market: n.kind === 'station' && n.faction ? newMarket(n.name, n.faction, r) : null, yard: !!n.yard,
      siege: 0, siegeBy: -1, desc: n.desc,
    }));
    for (const [i, cl] of Object.entries(GARRISON)) { const nd = s.nodes[+i]; nd.garrison = cl.map((c) => s.pirateSpec(c, 0.85 + r() * 0.15)); if (nd.kind !== 'pirate') nd.owner = 'pirate'; }
    s.lanes = LANES.map(([a, b]) => ({ a, b, len: Math.hypot(s.nodes[a].x - s.nodes[b].x, s.nodes[a].z - s.nodes[b].z) }));
    const hold = Object.fromEntries(GOOD_IDS.map((g) => [g, 0])) as Record<GoodId, number>;
    hold.fuel = 80; hold.missiles = 10; hold.parts = 4;
    s.fleet = { ships: [{ id: 'f1', cls: 'cutter', name: SHIP_NAMES[0], hull: CLASSES.cutter.hull, shield: CLASSES.cutter.shield }], at: 0, to: -1, prog: 0, path: [], last: 0, credits: 450, hold, building: null };
    // five merchants: two Kessler haulers, two Halcyon tankers, a Guild clipper
    const mk: [ClassId, Faction][] = [['hauler', 'kessler'], ['tanker', 'halcyon'], ['clipper', 'guild'], ['hauler', 'kessler'], ['tanker', 'halcyon']];
    mk.forEach(([c, f], k) => s.merchants.push(s.newMerchant(c, f, k)));
    s.log.push('The fleet is one cutter, docked at the rock.');
    return s;
  }
  static load(d: SectorSave): Sector {
    const s = new Sector();
    Object.assign(s, { seed: d.seed, t: d.t, nid: d.nid, nodes: d.nodes, lanes: d.lanes, merchants: d.merchants, patrols: d.patrols, fleet: d.fleet, standing: d.standing, contact: d.contact, won: d.won, log: d.log ?? [] });
    if (d.stats) s.stats = { ...s.stats, ...d.stats };
    s.spawnT = d.spawnT; s.incomeT = d.incomeT; s.heat = d.heat ?? d.t;
    s.rnd = mulberry((d.seed ^ Math.floor(d.t * 10)) >>> 0);
    return s;
  }
  save(): SectorSave {
    return { v: 1, seed: this.seed, t: this.t, nid: this.nid, nodes: this.nodes, lanes: this.lanes, merchants: this.merchants, patrols: this.patrols, fleet: this.fleet, standing: this.standing, contact: this.contact, won: this.won, spawnT: this.spawnT, incomeT: this.incomeT, log: this.log.slice(-30), stats: { ...this.stats }, heat: this.heat };
  }
  private say(t: string) { this.log.push(t); if (this.log.length > 40) this.log.shift(); }

  // ---------------------------------------------------------------- builders
  pirateSpec(c: ClassId, frac = 1): ShipSpec { return { id: 'p' + this.nid++, cls: c, name: c === 'raider' ? `RAIDER ${['ASH', 'GRIN', 'HOOK', 'SAW', 'TALON', 'VEX', 'WICK'][this.nid % 7]}` : `MARAUDER ${['MAW', 'BRUTE', 'KRAKEN', 'GALLOWS'][this.nid % 4]}`, hull: Math.round(CLASSES[c].hull * frac), missiles: CLASSES[c].magazine }; }
  private newMerchant(c: ClassId, f: Faction, k: number): Merchant {
    const st = this.nodes.filter((n) => n.kind === 'station'), at = st[k % st.length].id, caps = MERCHANT_CAPTAINS[f];
    const cargo: Partial<Record<GoodId, number>> = c === 'hauler' ? { ore: 60 + Math.round(this.rnd() * 40), carbon: 20 + Math.round(this.rnd() * 20), parts: 10 + Math.round(this.rnd() * 10) }
      : c === 'tanker' ? { ice: 50 + Math.round(this.rnd() * 40), fuel: 60 + Math.round(this.rnd() * 60) }
        : { missiles: 12 + Math.round(this.rnd() * 10), parts: 8 + Math.round(this.rnd() * 8), salvage: 6 };
    return { id: this.nid++, cls: c, faction: f, name: `${CLASSES[c].name} ${['ORE QUEEN', 'GOOD HOPE', 'PATIENCE', 'BLUE MULE', 'STEADY', 'LONG HAUL', 'MERCY', 'TEMPEST'][(this.nid + k) % 8]}`, captain: caps[k % caps.length], cargo, credits: 600, hull: CLASSES[c].hull, at, to: -1, prog: 0, path: [], wait: 5 + this.rnd() * 20, alive: true, respawn: 0 };
  }

  // ---------------------------------------------------------------- graph
  lanesOf(n: number) { return this.lanes.filter((l) => l.a === n || l.b === n); }
  lane(a: number, b: number) { return this.lanes.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a)) ?? null; }
  /** the shortest path a -> b by length (Dijkstra over 12 nodes); avoid: nodes not to pass through */
  path(a: number, b: number, avoid: (n: number) => boolean = () => false): number[] {
    const N = this.nodes.length, dist = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = new Array(N).fill(false);
    dist[a] = 0;
    for (;;) {
      let u = -1; for (let i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || u === b) break;
      done[u] = true;
      for (const l of this.lanesOf(u)) { const v = l.a === u ? l.b : l.a; if (v !== b && avoid(v)) continue; const d = dist[u] + l.len; if (d < dist[v]) { dist[v] = d; prev[v] = u; } }
    }
    if (dist[b] === Infinity) return [];
    const out: number[] = []; for (let v = b; v !== a; v = prev[v]) out.unshift(v);
    return out;
  }
  /** the fleet's speed (its slowest hull) and fuel per map unit */
  warp() { return Math.min(...this.fleet.ships.map((s) => CLASSES[s.cls].warp)); }
  fuelPer() { return this.fleet.ships.reduce((t, s) => t + CLASSES[s.cls].fuel, 0) / 100; }
  routeTo(to: number) {
    const from = this.fleet.to >= 0 ? this.fleet.to : this.fleet.at;
    const lenOf = (p: number[]) => { let L = 0, prev = from; for (const n of p) { L += this.lane(prev, n)?.len ?? 0; prev = n; } return L; };
    // a clear way round the pirates' garrisons and parked patrols when the hold's fuel covers it (the shortest path ran
    // the fleet into the same garrison on its way home again and again, each time withdrawing: seed 7 stalled)
    const direct = to === from ? [] : this.path(from, to), safe = to === from ? [] : this.path(from, to, (n) => this.hostileAt(n));
    const p = safe.length && direct.some((n) => n !== to && this.hostileAt(n)) && Math.ceil(lenOf(safe) * this.fuelPer()) <= this.fleet.hold.fuel ? safe : direct;
    let len = lenOf(p);
    if (this.fleet.to >= 0) { const l = this.lane(this.fleet.at, this.fleet.to); if (l) len += l.len * (1 - this.fleet.prog); }
    return { path: p, len, time: len / this.warp(), fuel: Math.ceil(len * this.fuelPer()) };
  }
  hostileAt(n: number) { return this.nodes[n].garrison.length > 0 || this.patrols.some((p) => p.at === n && p.to < 0); }

  // ---------------------------------------------------------------- orders
  travel(to: number): string | null {
    const f = this.fleet;
    if (this.contact) return 'CONTACT: DEAL WITH IT FIRST';
    if (!f.ships.length) return 'NO SHIPS';
    if (to === f.at && f.to < 0) return 'ALREADY HERE';
    const r = this.routeTo(to);
    if (!r.path.length && f.to < 0) return 'NO ROUTE';
    if (r.fuel > f.hold.fuel) return `NOT ENOUGH FUEL (${r.fuel} NEEDED)`;
    if (f.to >= 0) { f.path = r.path; return null; }
    f.path = r.path;
    this.depart();
    return null;
  }
  private depart() {
    const f = this.fleet; if (!f.path.length) return;
    const next = f.path[0], l = this.lane(f.at, next); if (!l) { f.path = []; return; }
    const cost = Math.ceil(l.len * this.fuelPer());
    if (f.hold.fuel < cost) { f.path = []; this.events.push({ k: 'nofuel', node: f.at }); return; }
    f.hold.fuel -= cost;
    f.path.shift(); f.to = next; f.prog = 0; f.last = f.at;
    this.events.push({ k: 'depart', node: f.at, to: next });
  }
  /** turn back to the node we came from (WITHDRAW from a contact): the lane's fuel again */
  withdraw() {
    const f = this.fleet; const back = f.last;
    this.contact = null;
    if (back === f.at) return;
    const l = this.lane(f.at, back); if (!l) return;
    const cost = Math.ceil(l.len * this.fuelPer());
    f.hold.fuel = Math.max(0, f.hold.fuel - cost);
    f.path = []; f.to = back; f.prog = 0; f.last = f.at;
    this.say(`The fleet withdraws toward ${this.nodes[back].name}.`);
  }

  // ---------------------------------------------------------------- the clock
  update(dt: number) {
    if (dt <= 0) return;
    this.t += dt;
    this.moveFleet(dt);
    this.moveMerchants(dt);
    this.movePatrols(dt);
    this.sieges(dt);
    for (const n of this.nodes) if (n.market) tickMarket(n.market, dt, this.rnd);
    for (const k of ['kessler', 'halcyon', 'guild'] as Faction[]) this.standing[k] = Math.min(60, this.standing[k] + dt / 60);
    // income from held fields, once a minute
    this.incomeT += dt;
    if (this.incomeT >= 60) {
      this.incomeT -= 60;
      for (const n of this.nodes) if (n.owner === 'player' && n.kind !== 'home' && n.siege <= 0 && Object.keys(n.yield).length) this.events.push({ k: 'income', node: n.id, y: n.yield });
    }
    // a hull on the slip at home
    const b = this.fleet.building;
    if (b) { b.t -= dt; if (b.t <= 0) { this.fleet.building = null; const name = this.freeName(); this.fleet.ships.push({ id: 'f' + this.nid++, cls: b.cls, name, hull: CLASSES[b.cls].hull, shield: CLASSES[b.cls].shield }); this.events.push({ k: 'built', name, cls: b.cls }); this.say(`${name} (${CLASSES[b.cls].name}) launched from the rock.`); } }
    if (!this.won && this.held() >= WIN_NODES) { this.won = true; this.events.push({ k: 'won' }); this.say('Five nodes held. The sector answers to the rock.'); }
  }
  private moveFleet(dt: number) {
    const f = this.fleet;
    if (this.contact || f.to < 0) { if (!this.contact && f.path.length) this.depart(); return; }
    const l = this.lane(f.at, f.to); if (!l) { f.to = -1; return; }
    f.prog += this.warp() * dt / l.len;
    // ships out of battle top their shields up on the way
    for (const s of f.ships) s.shield = CLASSES[s.cls].shield;
    if (f.prog < 1) return;
    f.at = f.to; f.to = -1; f.prog = 0;
    this.events.push({ k: 'arrive', node: f.at });
    this.say(`The fleet arrives at ${this.nodes[f.at].name}.`);
    this.checkContact();
    if (!this.contact && f.path.length) this.depart();
  }
  /** pirates at the fleet's node: a garrison or a patrol stops the fleet */
  checkContact() {
    const f = this.fleet; if (f.to >= 0 || this.contact) return;
    const n = this.nodes[f.at];
    const p = this.patrols.find((q) => q.at === f.at && q.to < 0);
    if (p) this.contact = { k: 'patrol', id: p.id };
    else if (n.garrison.length) this.contact = { k: 'garrison', node: n.id };
    if (this.contact) { f.path = []; this.events.push({ k: 'contact', c: this.contact }); }
  }
  /** a merchant's hop: lane speed, a wait at each station where it trades with the market */
  private moveMerchants(dt: number) {
    for (const m of this.merchants) {
      if (!m.alive) { m.respawn -= dt; if (m.respawn <= 0) { const n = this.newMerchant(m.cls, m.faction, m.id); Object.assign(m, { ...n, id: m.id, captain: m.captain, name: m.name }); this.say(`${m.name} is back on the lanes.`); } continue; }
      if (m.to < 0) {
        m.wait -= dt; if (m.wait > 0) continue;
        if (!m.path.length) {
          const st = this.nodes.filter((n) => (n.kind === 'station' || (n.kind === 'home' && this.rnd() < 0.25)) && n.id !== m.at);
          const dest = st[Math.floor(this.rnd() * st.length)];
          m.path = this.path(m.at, dest.id, (v) => this.nodes[v].owner === 'pirate' && v !== dest.id);
          if (!m.path.length) { m.wait = 10; continue; }
        }
        m.to = m.path.shift()!; m.prog = 0;
      }
      const l = this.lane(m.at, m.to); if (!l) { m.to = -1; continue; }
      m.prog += CLASSES[m.cls].warp * dt / l.len;
      if (m.prog < 1) continue;
      m.at = m.to; m.to = -1; m.prog = 0;
      const n = this.nodes[m.at];
      if (!m.path.length) { m.wait = 25 + this.rnd() * 30; if (n.market) merchantVisit(n.market, m.cargo, this.rnd); }
      else m.wait = 2;
    }
  }
  /** pirate patrols: spawn from Corsair Rock, pick a prey (a claim of yours, a merchant's road, a free field), go */
  private movePatrols(dt: number) {
    const rock = this.nodes.find((n) => n.kind === 'pirate')!;
    if (rock.owner === 'pirate') {
      if (this.stats.seen > 0 || this.fleet.at !== 0 || this.fleet.to >= 0) this.heat += dt;
      if (this.heat > 0) this.spawnT -= dt;
      const cap = 1 + Math.min(2, Math.floor(this.heat / 900));
      if (this.spawnT <= 0 && this.patrols.length < cap) {
        this.spawnT = 170 + this.rnd() * 60;
        // one raider at first (a cutter's fight), two from 8 min, a third hull from 16, a marauder on top from 32
        // (each node held brings it on sooner); a second patrol from 15 min, a third from 30
        const lvl = Math.min(4, Math.floor(this.heat / 480 + Math.max(0, this.held() - 1) * 0.3));
        const ships: ClassId[] = lvl >= 1 ? ['raider', 'raider'] : ['raider'];
        if (lvl >= 2) ships.push(this.rnd() < 0.5 ? 'raider' : 'marauder');
        if (lvl >= 4) ships.push('marauder');
        const p: Patrol = { id: this.nid++, ships: ships.map((c) => this.pirateSpec(c)), at: rock.id, to: -1, prog: 0, path: [], target: -1, wait: 3, home: false };
        this.patrols.push(p);
        this.events.push({ k: 'patrol', id: p.id });
        this.say(`A Red Thirteen patrol (${ships.length} hulls) leaves Corsair Rock.`);
      } else if (this.spawnT <= 0) this.spawnT = 30;
    }
    for (const p of this.patrols) {
      if (p.to < 0) {
        // at a node: wreck merchants, besiege claims, then move on
        const here = this.nodes[p.at];
        // (a station's guns cover the traders docked there; out on the fields they are prey)
        const safe = here.kind === 'station' || here.kind === 'home';
        for (const m of this.merchants) if (!safe && m.alive && m.at === p.at && m.to < 0 && !(this.fleet.at === p.at && this.fleet.to < 0)) { m.alive = false; m.respawn = 150; this.events.push({ k: 'merchantLost', id: m.id, node: p.at }); this.say(`Pirates gut ${m.name} at ${here.name}.`); }
        if (here.owner === 'player' && here.kind !== 'home' && here.siege <= 0 && !(this.fleet.at === p.at && this.fleet.to < 0)) { here.siege = SIEGE_T; here.siegeBy = p.id; this.events.push({ k: 'siege', node: here.id }); this.say(`Pirates besiege ${here.name}! ${SIEGE_T} s to relieve it.`); }
        if (here.siegeBy === p.id && here.siege > 0) continue;
        p.wait -= dt; if (p.wait > 0) continue;
        if (!p.path.length) {
          const mine = this.nodes.filter((n) => n.owner === 'player' && n.kind !== 'home');
          const merch = this.merchants.filter((m) => m.alive).map((m) => this.nodes[m.to >= 0 ? m.to : m.at]).filter((n) => n.kind === 'field' || n.kind === 'derelict');
          const free = this.nodes.filter((n) => n.kind === 'field' && n.owner === 'neutral');
          const pool = mine.length && this.rnd() < 0.35 ? mine : merch.length && this.rnd() < 0.6 ? merch : free.length ? free : [rock];
          const tgt = pool[Math.floor(this.rnd() * pool.length)];
          p.target = tgt.id; p.path = this.path(p.at, tgt.id);
          if (!p.path.length) { p.wait = 15; continue; }
        }
        p.to = p.path.shift()!; p.prog = 0;
      }
      const l = this.lane(p.at, p.to); if (!l) { p.to = -1; continue; }
      p.prog += 7.5 * dt / l.len;
      if (p.prog < 1) continue;
      p.at = p.to; p.to = -1; p.prog = 0; p.wait = 8 + this.rnd() * 10;
      // a free field the patrol reaches becomes theirs
      const n = this.nodes[p.at];
      if (!p.path.length && n.kind === 'field' && n.owner === 'neutral' && !n.garrison.length && this.rnd() < 0.5 && !(this.fleet.at === p.at && this.fleet.to < 0)) {
        n.owner = 'pirate'; n.garrison = p.ships; this.patrols = this.patrols.filter((q) => q !== p); this.say(`Pirates dig in at ${n.name}.`); break;
      }
      if (this.fleet.at === p.at && this.fleet.to < 0 && !this.contact) { this.contact = { k: 'patrol', id: p.id }; this.fleet.path = []; this.events.push({ k: 'contact', c: this.contact }); }
    }
  }
  private sieges(dt: number) {
    for (const n of this.nodes) {
      if (n.siege <= 0) continue;
      const p = this.patrols.find((q) => q.id === n.siegeBy);
      if (!p || p.at !== n.id || p.to >= 0) { n.siege = 0; n.siegeBy = -1; continue; }
      if (this.fleet.at === n.id && this.fleet.to < 0) continue; // the fleet is here: the contact decides it
      n.siege -= dt;
      if (n.siege <= 0) {
        n.owner = 'pirate'; n.garrison = p.ships; n.siegeBy = -1;
        this.patrols = this.patrols.filter((q) => q !== p);
        this.events.push({ k: 'lost', node: n.id }); this.say(`${n.name} falls to the pirates.`);
      }
    }
  }

  // ---------------------------------------------------------------- contacts and battles
  /** who the fleet faces in the current contact */
  enemyOf(c: Contact): ShipSpec[] {
    if (c.k === 'garrison') return this.nodes[c.node].garrison;
    if (c.k === 'patrol') return this.patrols.find((p) => p.id === c.id)?.ships ?? [];
    const m = this.merchants.find((q) => q.id === c.id);
    return m ? [{ id: 'm' + m.id, cls: m.cls, name: m.name, hull: m.hull, cargo: m.cargo }] : [];
  }
  fleetSpecs(): ShipSpec[] {
    let mis = this.fleet.hold.missiles;
    return this.fleet.ships.map((s) => { const take = Math.min(mis, CLASSES[s.cls].magazine); mis -= take; return { id: s.id, cls: s.cls, name: s.name, hull: s.hull, shield: s.shield, missiles: take }; });
  }
  /** begin a raid on a merchant at the fleet's node (it becomes the contact) */
  raid(id: number): string | null {
    const m = this.merchants.find((q) => q.id === id && q.alive);
    if (!m || m.at !== this.fleet.at || m.to >= 0 || this.fleet.to >= 0) return 'NOT IN REACH';
    this.contact = { k: 'merchant', id };
    return null;
  }
  applyBattle(c: Contact, r: BattleResult): string[] {
    const notes: string[] = [];
    const f = this.fleet;
    this.stats.battles++; if (r.winner === 0) this.stats.won++;
    this.stats.kills += r.kills; this.stats.hullsLost += r.lost;
    // our hulls: damage, the dead, the missiles left
    const used = this.fleetSpecs().reduce((t, s) => t + (s.missiles ?? 0), 0) - r.ships.filter((s) => s.side === 0).reduce((t, s) => t + s.missiles, 0);
    f.hold.missiles = Math.max(0, f.hold.missiles - used);
    for (const s of r.ships.filter((q) => q.side === 0)) {
      const fs = f.ships.find((q) => q.id === s.id); if (!fs) continue;
      if (!s.alive) { notes.push(`${fs.name} was lost.`); this.say(`${fs.name} is lost with all drones aboard.`); }
      fs.hull = s.hull; fs.shield = s.shield;
    }
    f.ships = f.ships.filter((s) => r.ships.find((q) => q.id === s.id)?.alive !== false);
    // the enemy: who is left where
    const foes = r.ships.filter((q) => q.side === 1);
    const left = (list: ShipSpec[]) => list.filter((s) => { const q = foes.find((x) => x.id === s.id); return q && q.alive && !q.escaped; }).map((s) => ({ ...s, hull: foes.find((x) => x.id === s.id)!.hull }));
    if (c.k === 'garrison') {
      const n = this.nodes[c.node]; n.garrison = left(n.garrison);
      if (!n.garrison.length) {
        if (n.kind === 'pirate') { n.owner = 'player'; notes.push('Corsair Rock is broken. Its dock is yours: it counts as held.'); this.say('Corsair Rock falls. The raids will stop.'); this.events.push({ k: 'claimed', node: n.id }); }
        else { n.owner = 'neutral'; notes.push(`${n.name} is clear. Plant a claim beacon (3 parts) to hold it.`); }
      }
    } else if (c.k === 'patrol') {
      const p = this.patrols.find((q) => q.id === c.id);
      if (p) { p.ships = left(p.ships); if (!p.ships.length) { this.patrols = this.patrols.filter((q) => q !== p); for (const n of this.nodes) if (n.siegeBy === c.id) { n.siege = 0; n.siegeBy = -1; } notes.push('The patrol is destroyed.'); } }
    } else {
      const m = this.merchants.find((q) => q.id === c.id);
      if (m) {
        const fs = foes[0];
        this.standing[m.faction] -= fs && !fs.alive ? 45 : 25;
        notes.push(`${FACTION_NAME(m.faction)} will remember this (standing ${Math.round(this.standing[m.faction])}).`);
        if (fs && !fs.alive) { m.alive = false; m.respawn = 200; m.cargo = {}; }
        else if (fs) { m.hull = fs.hull; m.wait = 0; m.path = []; }
      }
    }
    // loot into the hold (what does not fit is left drifting)
    if (r.winner === 0) {
      f.credits += r.loot.credits;
      if (r.loot.credits) notes.push(`Bounty paid: ${r.loot.credits} CR.`);
      let lostN = 0;
      for (const [g, v] of Object.entries(r.loot.goods) as [GoodId, number][]) { const room = Math.floor(this.room() / GOODS[g].bulk), n = Math.min(v, room); f.hold[g] += n; lostN += v - n; }
      if (lostN > 0) notes.push(`The hold is full: ${lostN} units left drifting.`);
    }
    this.contact = null;
    if (!f.ships.length) { notes.push('The fleet is gone. Lay down a new hull at the rock.'); f.at = 0; f.to = -1; f.path = []; }
    return notes;
  }
  /** an auto-resolved or lost fight leaves the fleet where it was; a loss with ships left sends them home */
  retreatHome() { const f = this.fleet; if (f.at !== 0 && f.ships.length) { f.path = this.path(f.at, 0); this.depart(); } }

  // ---------------------------------------------------------------- the hold, claims, the yard
  holdCap() { return this.fleet.ships.reduce((t, s) => t + CLASSES[s.cls].cargo, 0); }
  holdUsed() { return GOOD_IDS.reduce((t, g) => t + this.fleet.hold[g] * GOODS[g].bulk, 0); }
  room() { return Math.max(0, this.holdCap() - this.holdUsed()); }
  canClaim(n: number): string | null {
    const nd = this.nodes[n], f = this.fleet;
    if (nd.kind !== 'field' && nd.kind !== 'derelict') return 'ONLY FIELDS AND THE BONEYARD';
    if (nd.owner === 'player') return 'ALREADY HELD';
    if (f.at !== n || f.to >= 0) return 'THE FLEET MUST BE THERE';
    if (nd.garrison.length || this.hostileAt(n)) return 'CLEAR THE PIRATES FIRST';
    if (f.hold.parts < 3) return 'NEEDS 3 PARTS';
    return null;
  }
  claim(n: number): string | null {
    const why = this.canClaim(n); if (why) return why;
    const nd = this.nodes[n];
    this.fleet.hold.parts -= 3; nd.owner = 'player'; nd.siege = 0;
    if (nd.kind === 'derelict') { this.fleet.hold.salvage += Math.min(30, Math.floor(this.room())); this.fleet.hold.parts += 4; }
    this.events.push({ k: 'claimed', node: n }); this.say(`A claim beacon is lit at ${nd.name}.`); this.stats.claims++;
    return null;
  }
  held() { return this.nodes.filter((n) => n.owner === 'player').length; }
  freeName() { const used = new Set(this.fleet.ships.map((s) => s.name)); return SHIP_NAMES.find((n) => !used.has(n)) ?? `HULL ${this.nid}`; }
  buyShip(cls: ClassId): string | null {
    const f = this.fleet, n = this.nodes[f.at], d = CLASSES[cls];
    if (!n.yard || f.to >= 0) return 'NO YARD HERE';
    if (f.ships.length + (f.building ? 1 : 0) >= MAX_FLEET) return `THE FLEET IS FULL (${MAX_FLEET})`;
    if (f.credits < d.price) return 'NOT ENOUGH CREDITS';
    if (n.faction && this.standing[n.faction] < -50) return 'THE YARD WILL NOT DEAL WITH YOU';
    f.credits -= d.price;
    const name = this.freeName();
    f.ships.push({ id: 'f' + this.nid++, cls, name, hull: d.hull, shield: d.shield });
    this.say(`${name} (${d.name}) bought at ${n.name}.`);
    return null;
  }
  /** a hull laid down on the rock's slip: the base pays the rock materials (the caller), the hold the parts */
  canLayDown(cls: ClassId): string | null {
    const f = this.fleet, d = CLASSES[cls];
    if (!d.build) return 'NOT BUILT AT HOME';
    if ((f.at !== 0 || f.to >= 0) && f.ships.length) return 'THE FLEET MUST BE AT THE ROCK';
    if (f.building) return 'THE SLIP IS BUSY';
    if (f.ships.length >= MAX_FLEET) return `THE FLEET IS FULL (${MAX_FLEET})`;
    if (f.hold.parts < d.build.parts) return `NEEDS ${d.build.parts} PARTS IN THE HOLD`;
    return null;
  }
  layDown(cls: ClassId): string | null {
    const why = this.canLayDown(cls); if (why) return why;
    const b = CLASSES[cls].build!;
    this.fleet.hold.parts -= b.parts;
    this.fleet.building = { cls, t: b.time, total: b.time };
    this.say(`A ${CLASSES[cls].name} keel is laid on the rock's slip.`);
    return null;
  }
  repairCost(atHome: boolean) { const dmg = this.fleet.ships.reduce((t, s) => t + (CLASSES[s.cls].hull - s.hull), 0); return atHome ? { parts: Math.ceil(dmg / 120), cr: 0, dmg } : { parts: 0, cr: Math.ceil(dmg * 0.9), dmg }; }
  repair(atHome: boolean): string | null {
    const f = this.fleet, c = this.repairCost(atHome);
    if (c.dmg <= 0) return 'NOTHING TO REPAIR';
    if (atHome ? f.hold.parts < c.parts : f.credits < c.cr) return atHome ? `NEEDS ${c.parts} PARTS` : `NEEDS ${c.cr} CR`;
    if (atHome) f.hold.parts -= c.parts; else f.credits -= c.cr;
    for (const s of f.ships) s.hull = CLASSES[s.cls].hull;
    return null;
  }
  /** fighting worth of the fleet as it is */
  fleetWorth() { return this.fleetSpecs().reduce((t, s) => t + worth(s.cls, (s.hull ?? 0) / CLASSES[s.cls].hull, s.missiles ?? 0), 0); }
  merchantAt(n: number) { return this.merchants.filter((m) => m.alive && m.at === n && m.to < 0); }
}
const FACTION_NAME = (f: Faction) => ({ unaa: 'UNAA', kessler: 'The Kessler Combine', halcyon: 'Halcyon Waterworks', guild: 'The Free Traders Guild', pirate: 'The Red Thirteen' })[f];
export { MERCHANT_CLASSES };
