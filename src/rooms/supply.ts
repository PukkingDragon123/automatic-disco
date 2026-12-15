// SUPPLY: how material reaches a room shell, a run of ghost tiles or a field, and who lays it (V9 2.7: "Material is
// delivered to the site stockpile. A builder beast lays 1 unit/s"; 2.1: the pod acts through its arms and drones;
// nothing is laid that was not delivered). Unit 07 works through the pod's CARRIER DRONES: an idle carrier on the pad
// takes a load out of the stores (the pod's hold and the containers), hangs it from its winch and flies it to the
// site's stockpile, lowers it, then stays over the site and lays what it brought at the pod's rate (1.5 s per unit),
// moving round the walls to the piece going up; then it flies home to charge and fetch more. Run tiles (belts,
// pipes, walls, fences, foundations, dams, field tiles: factory/build.ts lays them as site jobs) are served along the
// run, a tile at a time (0.5 s each once its material is down). Ripe field tiles are cut and the crop flown home.
// Beasts plug in through the hauler / builder API below (beasts-game): nothing here assumes a beast exists.
//
//   const S = new RoomSupply(game, set)          rooms/system.ts makes one; S.update(dt) every frame
//   S.needs()                                    [{ room, item, n, x, z }]: what rooms still want, after loads on the way
//   S.claim(room, item, n) / S.unclaim(...)      a hauler reserves part of a need (and gives it back)
//   S.drop(room, item, n)                        a hauler's load arrives: delivered to the stockpile (returns taken)
//   S.lay(room, dt, 'beast')                     a builder beast works dt seconds (returns work-seconds laid)
//   S.flights                                    the drones' runs (QA, the overlay)
//   S.dropLitter(id, n, x, z)                    items left on the ground (a demolished room): piles the drones fly home
//   S.paused                                     no new drone runs (QA; a hauler-only colony)
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Room, RoomSet } from './rooms';
import type { Site } from '../logistics/sites';
import { boundsOf } from './grid';
import { SHELL_MATS } from './materials';
import { RUN_KINDS } from '../logistics/catalog';
import { ripeFields, cutField } from './field';
import { pileGeo } from '../world/resources3d/piles';
import { meshesOf } from '../world/resources3d/mats';
import { ITEMS } from '../factory/items';
import { kickDust } from '../juice/dust';

/** what one carrier lifts in one flight, by item (a winch load) */
const CAP_DEFAULT = 8;
const CAP: Record<string, number> = { plank: 10, brick: 12, iron_plate: 8, concrete: 6, reinforced_plate: 4, ore: 10, soil: 12, iron_rod: 6, glass: 6 };
/** a carrier sets out only with this much of its battery left (it charges on the pad between runs) */
const MIN_BATTERY = 0.45;

/** the colony's drone, as far as supply needs it (src/colony/drones.ts) */
interface DroneLike {
  id: number; kind: string; x: number; y: number; z: number; docked: boolean; steering: boolean; limping: boolean; working: boolean;
  battery: number; def: { battery: number }; order: { k: string; x?: number; z?: number } | null;
  cargo: unknown; load: unknown; carrying: unknown; loadObj: THREE.Object3D | null; hook: THREE.Object3D;
}
type StopK = 'room' | 'site' | 'cut' | 'pick' | 'mach' | 'take';
/** items lying on the ground (a demolished room's refund): a pile the drones lift and fly to the stores */
export interface Litter { id: string; n: number; x: number; y: number; z: number; obj: THREE.Object3D | null; taken: boolean }
/** a built machine as the supply reads it (factory.ts FBuilding) */
/** fed with fodder (refilled below the first number, up to the second) */
const FEED: Record<string, [number, number]> = { cage_trap: [2, 2], trough: [6, 16] };
interface MachLike { kind?: string; x: number; z: number; outBuf?: Map<string, number>; def?: { store?: number; burner?: boolean }; dead?: boolean; status?: string; note?: string; recipe?: { in: Record<string, number | undefined> } | null; inBuf: Map<string, number> }
interface Stop { k: StopK; room?: Room; site?: Site; mach?: MachLike; field?: { x: number; y: number; z: number; dead: boolean }; lit?: Litter; x: number; z: number; give: number; landed?: boolean }
export interface Flight {
  drone: DroneLike; item: string | null; n: number; stops: Stop[]; i: number;
  phase: 'out' | 'work' | 'home'; cargo: THREE.Object3D | null; crop: Record<string, number>; t: number; laid: number;
  /** the order this flight last gave (another system changing it takes the drone back) */
  want: { k: string; x?: number; z?: number } | null;
}

export class RoomSupply {
  flights: Flight[] = [];
  litter: Litter[] = [];
  /** no new drone runs while set (flights under way finish) */
  paused = false;
  /** hauler claims per room and item (beasts carrying loads to it) */
  private claims = new Map<number, Record<string, number>>();
  /** carriers this many seconds idle before they are sent (lets the player's own orders win) */
  private idle = new Map<number, number>();
  private fxT = 0;
  constructor(readonly g: Game, readonly set: RoomSet) {}
  private get f() { return this.g.factory; }
  private get colony() { return this.g.colony as unknown as { drones: DroneLike[]; pod: { x: number; y: number; z: number } } | null; }

  // ------------------------------------------------------------------ the hauler / builder API
  /** units of an item on their way to a room (drone loads and hauler claims) */
  private coming(r: Room, id: string) {
    let n = this.claims.get(r.id)?.[id] ?? 0;
    for (const fl of this.flights) if (fl.item === id) for (const s of fl.stops.slice(fl.i)) if (s.room === r) n += s.give;
    return n;
  }
  /** what each unfinished room still wants, after the loads on their way */
  needs(): { room: Room; item: string; n: number; x: number; z: number }[] {
    const out: { room: Room; item: string; n: number; x: number; z: number }[] = [];
    for (const r of this.set.list) {
      if (r.done) continue;
      const p = pileAt(r);
      for (const [id, n] of Object.entries(r.shell.missing())) { const k = n - this.coming(r, id); if (k > 0) out.push({ room: r, item: id, n: k, x: p.x, z: p.z }); }
    }
    return out;
  }
  claim(r: Room, id: string, n: number) { const c = this.claims.get(r.id) ?? {}; c[id] = (c[id] ?? 0) + n; this.claims.set(r.id, c); }
  unclaim(r: Room, id: string, n: number) { const c = this.claims.get(r.id); if (c) c[id] = Math.max(0, (c[id] ?? 0) - n); }
  /** a load arrives at the room's stockpile (a hauler's, or a drone's): returns how many the bill took */
  drop(r: Room, id: string, n: number): number {
    if (!this.set.byId(r.id)) return 0;
    this.unclaim(r, id, n);
    const k = r.shell.deliver(id, n);
    if (k > 0) this.g.emit('room-delivered', { room: r, item: id, n: k });
    return k;
  }
  /** a builder works on a room for dt seconds (only as far as the delivered units allow) */
  lay(r: Room, dt: number, who: 'beast' | 'robot' = 'beast'): number { return this.set.byId(r.id) ? r.shell.work(dt, who) : 0; }

  /** items left on the ground: a pile there until a drone lifts it */
  dropLitter(id: string, n: number, x: number, z: number, y = this.g.region.heightAt(x, z)) {
    if (n <= 0) return;
    let obj: THREE.Object3D | null = null;
    try { obj = meshesOf(pileGeo(id, Math.min(30, n), 11 + this.litter.length)); obj.position.set(x, y, z); obj.rotation.y = (x * 7 + z * 3) % 6.28; this.g.world.scene.add(obj); } catch { obj = null; }
    this.litter.push({ id, n, x, y, z, obj, taken: false });
  }

  // ------------------------------------------------------------------ the drones
  /** a room was taken down: loads flying to it go back to the stores */
  roomGone(r: Room) {
    this.claims.delete(r.id);
    for (const fl of this.flights) { fl.stops = fl.stops.filter((s, i) => i < fl.i || s.room !== r); if (fl.i >= fl.stops.length && fl.phase !== 'home') this.goHome(fl); }
  }
  private free(d: DroneLike) {
    return d.kind === 'carrier' && d.docked && !d.order && !d.steering && !d.limping && !d.cargo && !d.load && !d.carrying && !d.loadObj && d.battery >= d.def.battery * MIN_BATTERY && !this.flights.some((f) => f.drone === d);
  }
  update(dt: number) {
    const col = this.colony; if (!col || !this.f) return;
    for (const fl of [...this.flights]) this.step(fl, dt);
    if (this.paused) return;
    for (const d of col.drones ?? []) {
      if (!this.free(d)) { this.idle.delete(d.id); continue; }
      const t = (this.idle.get(d.id) ?? 0) + dt; this.idle.set(d.id, t);
      if (t < 0.8) continue;
      const fl = this.plan(d);
      // (a carrier on a mining run, charging between trips, drops the run: salvage.ts would order it home again the
      // moment the flight leaves it orderless over the site, and that took every room flight back)
      if (fl) { this.idle.delete(d.id); (d as { resume?: unknown }).resume = null; this.flights.push(fl); this.fly(fl); }
    }
  }
  private bait(d: DroneLike): Flight | null {
    const f = this.f, fod = (ITEMS as Record<string, unknown>).fodder ? 'fodder' : 'feed', sig = (this.g.colony as unknown as { signalAt?: (x: number, z: number) => number } | null)?.signalAt;
    if (f.count(fod) < 2) return null;
    for (const b of (f.buildings ?? []) as unknown as MachLike[]) {
      if (b.kind !== 'cage_trap' || b.dead || (b.inBuf.get(fod) ?? 0) >= 2 || (sig && sig.call(this.g.colony, b.x, b.z) < 0.9) || this.flights.some((fl) => fl.stops.some((q) => q.mach === b))) continue;
      if (!f.take(fod, 2)) return null;
      return { drone: d, item: fod, n: 2, stops: [{ k: 'mach', mach: b, x: b.x, z: b.z, give: 2 }], i: 0, phase: 'out', cargo: null, crop: {}, t: 0, laid: 0, want: null };
    }
    return null;
  }
  /** a trough under a meal's worth with beasts in the colony: a load of fodder (before any wall: a beast starves in
   *  ten minutes, and while rooms go up step 1 always has a flight) */
  private feed(d: DroneLike): Flight | null {
    const f = this.f, fod = (ITEMS as Record<string, unknown>).fodder ? 'fodder' : 'feed', sig = (this.g.colony as unknown as { signalAt?: (x: number, z: number) => number } | null)?.signalAt;
    const herd = (this.g as unknown as { beasts?: { all?: () => unknown[] } }).beasts?.all?.().length ?? 0;
    if (!herd || f.count(fod) < 1) return null;
    for (const b of (f.buildings ?? []) as unknown as MachLike[]) {
      if (b.kind !== 'trough' || b.dead || (b.inBuf.get(fod) ?? 0) >= 2 || (sig && sig.call(this.g.colony, b.x, b.z) < 0.9) || this.flights.some((fl) => fl.stops.some((q) => q.mach === b))) continue;
      const n = Math.min(FEED.trough[1] - (b.inBuf.get(fod) ?? 0), f.count(fod), CAP[fod] ?? CAP_DEFAULT);
      if (n < 1 || !f.take(fod, n)) return null;
      return { drone: d, item: fod, n, stops: [{ k: 'mach', mach: b, x: b.x, z: b.z, give: n }], i: 0, phase: 'out', cargo: null, crop: {}, t: 0, laid: 0, want: null };
    }
    return null;
  }
  /** the next job for an idle carrier: a room's material, a run's tiles, laying stock already on site, a field's crop */
  private plan(d: DroneLike): Flight | null {
    const f = this.f;
    const mk = (item: string | null, n: number, stops: Stop[]): Flight => ({ drone: d, item, n, stops, i: 0, phase: 'out', cargo: null, crop: {}, t: 0, laid: 0, want: null });
    // 0. a cage trap's bait first (two fodder: the colony's first beast waits on it, not on a wall)
    const bait = this.bait(d); if (bait) return bait;
    // 0b. an empty trough: its fodder
    const feed = this.feed(d); if (feed) return feed;
    // 1. rooms, oldest first: the first missing item the stores hold
    for (const r of this.set.list) {
      if (r.done) continue;
      const miss = r.shell.missing();
      // the shell material first, the door's rod and the glazing after (the order they are laid in)
      const ids = Object.keys(miss).sort((a, b) => (a === SHELL_MATS[r.mat].item ? -1 : b === SHELL_MATS[r.mat].item ? 1 : 0));
      for (const id of ids) {
        const want = miss[id] - this.coming(r, id), have = f.count(id);
        if (want <= 0 || have < 1) continue;
        const n = Math.min(CAP[id] ?? CAP_DEFAULT, want, have);
        if (!f.take(id, n)) continue;
        const p = pileAt(r);
        return mk(id, n, [{ k: 'room', room: r, x: p.x, z: p.z, give: n }]);
      }
    }
    // 2. items lying on the ground (a demolished room): up to three piles near each other, flown to the stores
    const lit = this.litter.filter((l) => !l.taken);
    if (lit.length) {
      const stops: Stop[] = [];
      for (const l of lit) { if (stops.length >= 3 || (stops.length && Math.hypot(l.x - stops[0].x, l.z - stops[0].z) > 6)) continue; l.taken = true; stops.push({ k: 'pick', lit: l, x: l.x, z: l.z, give: 0 }); }
      return mk(null, 0, stops);
    }
    // 3. runs of ghost tiles (factory/build.ts): along the run from its oldest tile, a load of their item
    const sites = (f.sites?.list ?? []).filter((s) => RUN_KINDS.has(s.kind) && !this.flights.some((fl) => fl.stops.some((q, i) => i >= fl.i && q.site === s)));
    if (sites.length) {
      const first = sites.slice().sort((a, b) => a.t0 - b.t0 || a.id - b.id)[0];
      const out = f.sites.outstanding(first);
      const item = out.find(([id]) => f.count(id) >= 1)?.[0] ?? null;
      if (out.length && !item) { /* the run's material is not in the stores yet */ }
      else {
        const cap = item ? CAP[item] ?? CAP_DEFAULT : 0;
        const stops: Stop[] = [];
        let n = 0, at = first;
        const left = new Set(sites.filter((s) => s.kind === first.kind));
        while (at && stops.length < 12) {
          left.delete(at);
          const need = item ? Math.max(0, (at.need[item] ?? 0) - (at.got[item] ?? 0) - (at.resv[item] ?? 0)) : 0;
          if (item && n + need > Math.min(cap, f.count(item))) break;
          if (item && need === 0 && at.stage !== 'build') { /* nothing of this item: skip it */ }
          else { stops.push({ k: 'site', site: at, x: at.cx + at.fw / 2, z: at.cz + at.fd / 2, give: need }); n += need; }
          let best: Site | null = null, bd = 3.5;
          for (const s of left) { const dd = Math.hypot(s.cx - at.cx, s.cz - at.cz); if (dd < bd) { bd = dd; best = s; } }
          at = best!;
        }
        if (stops.length && (!item || n === 0 || f.take(item, n))) return mk(item, item ? n : 0, stops);
      }
    }
    // 3b. a built machine with a recipe, starved of an input the stores hold (the Field Bench's ingots, the
    // smelter's ore before any belt or hauler): a load into its input buffer
    // (and the beasts' fodder: a Cage Trap's bait, a trough running low; nothing else filled them before a hauler)
    // (the bait first: an empty trough waits for a beast to eat from it)
    const fod = (ITEMS as Record<string, unknown>).fodder ? 'fodder' : 'feed';
    const herd = (this.g as unknown as { beasts?: { all?: () => unknown[] } }).beasts?.all?.().length ?? 0;
    const order = ((f.buildings ?? []) as unknown as MachLike[]).filter((b) => herd || b.kind !== 'trough').sort((p, q) => Number(q.kind === 'cage_trap') - Number(p.kind === 'cage_trap'));
    // (only inside the pod's control range: past it the carrier turns for home and the load comes back)
    const sig = (this.g.colony as unknown as { signalAt?: (x: number, z: number) => number } | null)?.signalAt;
    for (const b of order) {
      if (b.dead || this.flights.some((fl) => fl.stops.some((q) => q.mach === b)) || (sig && sig.call(this.g.colony, b.x, b.z) < 0.9)) continue;
      const food = FEED[b.kind ?? ''];
      // (a burner with its fire out, the Burner Drill: fuel at its back, charcoal or coal first, logs only when spare)
      const fuel = !food && !!b.def?.burner && b.status === 'starved' && b.note === 'NO FUEL' ? (['charcoal', 'coal'].find((k) => f.count(k) >= 1) ?? (f.count('wood') >= 12 ? 'wood' : null)) : null;
      if (food ? (b.inBuf.get(fod) ?? 0) >= food[0] : !fuel && (!b.recipe || b.status !== 'starved')) continue;
      for (const [id, need] of Object.entries(food ? { [fod]: food[1] / 3 } : fuel ? { [fuel]: 2 } : b.recipe!.in)) {
        const short = (need ?? 0) * 3 - (b.inBuf.get(id) ?? 0), have = f.count(id);
        if (short <= 0 || have < 1 || !(ITEMS as Record<string, unknown>)[id]) continue;
        const n = Math.min(CAP[id] ?? CAP_DEFAULT, Math.ceil(short), have);
        if (!f.take(id, n)) continue;
        return mk(id, n, [{ k: 'mach', mach: b, x: b.x, z: b.z, give: n }]);
      }
    }
    // 3c. a machine's finished goods with no belt to take them (the bench's plates, the smelter's ingots): home to
    // the stores, a load at a time, so the next machine's carrier finds them there
    for (const b of (f.buildings ?? []) as unknown as MachLike[]) {
      if (b.dead || b.def?.store || !b.outBuf || this.flights.some((fl) => fl.stops.some((q) => q.mach === b)) || (sig && sig.call(this.g.colony, b.x, b.z) < 0.9)) continue;
      let n = 0; for (const [id, k] of b.outBuf) if (id !== 'steam') n += k;
      if (n >= 4 || (n > 0 && b.status === 'blocked')) return mk(null, 0, [{ k: 'take', mach: b, x: b.x, z: b.z, give: 0 }]);
    }
    // 4. stock on a site with nobody laying it (haulers delivered it)
    for (const r of this.set.list) if (!r.done && r.shell.cap() > r.shell.laid + 1e-3) { const p = pileAt(r); return mk(null, 0, [{ k: 'room', room: r, x: p.x, z: p.z, give: 0 }]); }
    // 5. ripe field tiles: up to six near each other, cut and flown home
    const ripe = ripeFields(f as never);
    if (ripe.length) {
      const stops: Stop[] = [];
      let at = ripe[0];
      const left = new Set(ripe);
      while (at && stops.length < 6) { left.delete(at); stops.push({ k: 'cut', field: at, x: at.x, z: at.z, give: 0 }); let best = null as typeof at | null, bd = 3; for (const s of left) { const dd = Math.hypot(s.x - at.x, s.z - at.z); if (dd < bd) { bd = dd; best = s; } } at = best!; }
      return mk(null, 0, stops);
    }
    return null;
  }
  private order(fl: Flight, o: Flight['want']) { fl.want = o ? { ...o } : null; fl.drone.order = o ? { ...o } as never : null; }
  /** launch: the load hangs from the winch, the drone flies to the first stop */
  private fly(fl: Flight) {
    if (fl.item && fl.n > 0) {
      try {
        const c = meshesOf(pileGeo(fl.item, Math.min(fl.n, 24), 5));
        c.scale.setScalar(0.85);
        this.g.world.scene.add(c);
        fl.cargo = c; fl.drone.loadObj = c;
      } catch { fl.cargo = null; }
    }
    fl.phase = 'out';
    const s = fl.stops[0];
    this.order(fl, { k: 'move', x: s.x, z: s.z });
  }
  private goHome(fl: Flight) {
    fl.phase = 'home';
    this.order(fl, { k: 'return' });
    fl.drone.working = false;
  }
  /** the drone was taken for something else (the player steered it, its battery ran flat, the signal went): what it
   *  still carries goes back to the stores */
  private abort(fl: Flight) {
    this.flights = this.flights.filter((q) => q !== fl);
    const d = fl.drone;
    const left = fl.item ? fl.stops.slice(fl.i).reduce((a, s) => a + s.give, 0) : 0;
    if (fl.item && left > 0) this.f.put(fl.item, left, d.x, d.z);
    for (const [id, n] of Object.entries(fl.crop)) if (n > 0) this.f.put(id, n, d.x, d.z);
    for (const s of fl.stops.slice(fl.i)) if (s.lit && !s.lit.obj?.parent) { /* lifted already: in the crop */ } else if (s.lit) s.lit.taken = false;
    if (fl.cargo) { fl.cargo.removeFromParent(); if (d.loadObj === fl.cargo) d.loadObj = null; }
    d.working = false;
  }
  private step(fl: Flight, dt: number) {
    const d = fl.drone, col = this.colony!;
    const mine = (o: Flight['want']) => (o === null ? d.order === null : !!d.order && d.order.k === o.k && d.order.x === o.x && d.order.z === o.z);
    if (!col.drones.includes(d) || d.steering || d.limping || (d.order !== null && !mine(fl.want))) { this.abort(fl); return; }
    fl.t += dt;
    if (fl.phase === 'home') {
      if (d.docked && d.order === null) {
        // the crop goes into the stores at the pod
        for (const [id, n] of Object.entries(fl.crop)) if (n > 0 && ITEMS[id as keyof typeof ITEMS]) this.f.put(id, n, col.pod.x, col.pod.z);
        if (fl.cargo) { fl.cargo.removeFromParent(); if (d.loadObj === fl.cargo) d.loadObj = null; }
        this.flights = this.flights.filter((q) => q !== fl);
      }
      return;
    }
    const s = fl.stops[fl.i];
    if (!s || (s.room && !this.set.byId(s.room.id)) || (s.site && !this.f.sites.list.includes(s.site)) || (s.field && s.field.dead)) { this.next(fl); return; }
    if (fl.phase === 'out') {
      if (d.order === null) {
        // over the stop: the load (this stop's share of it) is lowered onto the stockpile
        // (a machine taken down meanwhile: the load flies home with the rest)
        if (fl.item && s.give > 0 && !s.mach?.dead) this.unload(fl, s);
        fl.phase = 'work'; fl.t = 0; fl.laid = 0;
        d.working = true; fl.want = null;
      }
      return;
    }
    // work: lay (rooms at 1.5 s/unit, run tiles at their 0.5 s), or cut the crop
    if (s.k === 'room' && s.room) {
      const r = s.room, did = r.shell.work(dt, 'robot');
      fl.laid += did;
      // keep over the piece going up
      const p = piecePos(r);
      if (p && d.order === null && Math.hypot(d.x - p.x, d.z - p.z) > 1.6) this.order(fl, { k: 'move', x: p.x, z: p.z });
      if (did > 0) this.sparks(d, dt);
      // done when nothing more can be laid (everything delivered is in, or the shell is finished); a load still
      // falling onto the stockpile is waited for
      if (did <= 1e-6 && fl.t > 0.4 && (s.landed !== false || fl.t > 4)) this.next(fl);
    } else if (s.k === 'take' && s.mach) {
      if (fl.t > 0.8) {
        const ob = s.mach.outBuf!;
        for (const [id, n] of [...ob]) if (id !== 'steam' && n > 0 && ITEMS[id as keyof typeof ITEMS]) { fl.crop[id] = (fl.crop[id] ?? 0) + Math.floor(n); ob.set(id, n - Math.floor(n)); if (ob.get(id)! <= 1e-6) ob.delete(id); }
        if (!fl.cargo && Object.keys(fl.crop).length) { try { const c = meshesOf(pileGeo(Object.keys(fl.crop)[0], 6, 3)); c.scale.setScalar(0.7); this.g.world.scene.add(c); fl.cargo = c; d.loadObj = c; } catch { /* no pile model */ } }
        this.next(fl);
      }
    } else if (s.k === 'mach') {
      // the load is in the machine's hopper once it lands
      if ((s.landed !== false && fl.t > 0.4) || fl.t > 4) this.next(fl);
    } else if (s.k === 'site' && s.site) {
      const site = s.site;
      if (site.stage !== 'build') { if (fl.t > 2) this.next(fl); return; }
      const fin = this.f.sites.work(site, dt, 1);
      this.sparks(d, dt);
      if (fin) this.next(fl);
    } else if (s.k === 'pick' && s.lit) {
      if (fl.t > 0.8) {
        const l = s.lit;
        l.obj?.removeFromParent();
        fl.crop[l.id] = (fl.crop[l.id] ?? 0) + l.n;
        this.litter = this.litter.filter((q) => q !== l);
        kickDust(this.g, l.x, l.y + 0.05, l.z, 5, { rx: 0.2, speed: 0.7, up: 0.5, size: 2.2, life: 0.6 });
        if (!fl.cargo) { try { const c = meshesOf(pileGeo(l.id, Math.min(12, l.n), 4)); c.scale.setScalar(0.8); this.g.world.scene.add(c); fl.cargo = c; d.loadObj = c; } catch { /* no pile model */ } }
        this.next(fl);
      }
    } else if (s.k === 'cut' && s.field) {
      if (fl.t > 1.1) {
        const got = cutField(this.f as never, s.field as never);
        for (const [id, n] of Object.entries(got)) fl.crop[id] = (fl.crop[id] ?? 0) + n;
        if (!fl.cargo && Object.keys(fl.crop).length) {
          try { const id = Object.keys(fl.crop)[0]; const c = meshesOf(pileGeo(id, 6, 3)); c.scale.setScalar(0.7); this.g.world.scene.add(c); fl.cargo = c; d.loadObj = c; } catch { /* no pile model */ }
        }
        this.next(fl);
      }
    } else this.next(fl);
  }
  private next(fl: Flight) {
    fl.i++; fl.t = 0;
    const s = fl.stops[fl.i];
    if (!s) { this.goHome(fl); return; }
    fl.phase = 'out'; fl.drone.working = false;
    this.order(fl, { k: 'move', x: s.x, z: s.z });
  }
  /** this stop's share of the load: tossed from the winch onto the stockpile, delivered as it lands */
  private unload(fl: Flight, s: Stop) {
    const id = fl.item!, n = s.give, d = fl.drone;
    s.give = 0; fl.n -= n; s.landed = false;
    const give = () => {
      s.landed = true;
      if (s.room) { const k = this.drop(s.room, id, n); if (k < n) this.f.put(id, n - k, s.x, s.z); }
      else if (s.site) { const k = this.f.sites.list.includes(s.site) ? this.f.sites.deliver(s.site, id, n) : 0; if (k < n) this.f.put(id, n - k, s.x, s.z); }
      else if (s.mach) s.mach.inBuf.set(id, (s.mach.inBuf.get(id) ?? 0) + n);
    };
    if (fl.n <= 0 && fl.cargo) { fl.cargo.removeFromParent(); if (d.loadObj === fl.cargo) d.loadObj = null; fl.cargo = null; }
    const res = (this.g as unknown as { inventory?: { resources?: { drop(id: string, n: number, from: THREE.Vector3, to: THREE.Vector3, o?: { onLand?: () => void; scale?: number }): void } } }).inventory?.resources;
    const hook = d.hook.getWorldPosition(new THREE.Vector3());
    const y = s.room ? s.room.y : s.site ? s.site.y : this.g.region.heightAt(s.x, s.z);
    if (res) { try { res.drop(id, n, hook, new THREE.Vector3(s.x, y + 0.05, s.z), { onLand: give, scale: 0.8 }); return; } catch { /* no model for it */ } }
    give();
  }
  /** a puff of dust and a spark or two where the drone works */
  private sparks(d: DroneLike, dt: number) {
    this.fxT -= dt;
    if (this.fxT > 0) return;
    this.fxT = 0.35;
    const hp = d.hook.getWorldPosition(new THREE.Vector3());
    this.g.fx.burst(hp.x, hp.y - 0.2, hp.z, 3, 0xffd890, { glow: true, speed: 1.6, up: 0.6, size: 1.6, life: 0.25 } as never);
  }
  dispose() { for (const fl of [...this.flights]) this.abort(fl); }
}

/** the room's stockpile spot: a metre outside its first (north) wall, where the view piles what was delivered */
export function pileAt(r: Room) { const b = boundsOf(r.outline); return { x: b.x0 + 1.2, z: b.z0 - 1.1 }; }
/** where the piece going up now stands (the drone hovers over it) */
export function piecePos(r: Room): { x: number; z: number } | null {
  const sh = r.shell, plan = sh.plan;
  const p = plan.pieces.find((q) => sh.laid < q.w1 - 1e-6) ?? null;
  if (!p) return null;
  if (p.seg !== undefined) { const s = plan.segs[p.seg]; return { x: s.mx - s.nx * 0.4, z: s.mz - s.nz * 0.4 }; }
  if (p.rect !== undefined) {
    const rc = plan.outline.rects[p.rect], rf = plan.roofs[p.rect];
    if (p.kind === 'roof' && rf) return rf.axis === 'x' ? { x: rc.x + (p.strip ?? 0) + 0.5, z: rc.z + rc.d / 2 } : { x: rc.x + rc.w / 2, z: rc.z + (p.strip ?? 0) + 0.5 };
    return { x: rc.x + rc.w / 2, z: rc.z + (p.strip ?? 0) + 0.5 };
  }
  return null;
}
