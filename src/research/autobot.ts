// THE AUTOPLAY PLAYER (research/autoplay.ts drives it): what a steady first-time player does, through the same calls
// the player's clicks make. It thinks every 2 game seconds:
//   hands     idle claw arms work the nearest source of what the colony is short of (a wreck piece first, then trees,
//             a felled tree's logs and crown, ore and copper seams, loose rock for gravel); the fabricator works by
//             hand (ingots, plates, planks, rods, gears, wire, leaf fodder and fibre, the Neural Tab)
//   rooms     a plank shed, a work room by the pod (plank floor), a pen (trough, straw bed), a breeding pen (nest,
//             trough, 2 beds), a gene lab by the pod, a storeroom (2 crates), a mess hall (2 troughs, a crate), the
//             Memorial round Teo's grave, a bunkhouse, a research room (desk, shelf) and a barn, each once its row opens
//   machines  the inside rule holds as for the player's clicks (rooms/rooms.ts placeClass): the Field Bench in the
//             shed (hammered plates: the first machine plate), the smelter and the Implant Table in the work room (a
//             lamp there later makes it a Clinic), the Sampler, Sequencer and Splice Rig in the gene lab (the two rooms
//             stand in the pod's power reach); outdoors a burner drill on an ore seam and the Cage Traps
//   beasts    a Cage Trap by the nearest herd of a species the colony lacks (bait: leaf fodder), the catch led to the
//             pen and tamed, then a Neural Tab on the Implant Table and the hauler job; samples, vials and pairings
//             at the lab once it stands
// Every row of the table is met by these acts; nothing is stocked, granted or skipped.
import type { Game } from '../game/game';
import type { Path } from './path';
import { NODES } from './path';
import { roomsOf } from '../rooms/system';
import { outline, segments, boundsOf, maxSideFor, type Outline } from '../rooms/grid';
import { placeClass } from '../rooms/rooms';
import { ranchOf } from '../beasts/ranch';
import { setJob, scores } from '../beasts/beast';
import { allowedJobs } from '../beasts/jobs';
import { bodyOf } from '../beasts/pheno';
import { expressed, rumpsOf } from '../beasts/genome';
import { FDEFS, footW, footD, type FKind } from '../factory/defs';
import { RECIPE } from '../factory/recipes';

type Any = Record<string, any>;
export interface Spot { x: number; z: number }
/** the pod's own power reaches a building this far from it (factory.ts PLUG_REACH + a little) */
const POWER_R = 11;
/** a room by the pod: every corner this close to it, so the machines inside are on its power */
const NEAR_POD = 11.5;

export class Bot {
  private G: Any; private thinkT = 0; private said = new Set<string>();
  shed: Any = null; work: Any = null; lab: Any = null; pen: Any = null; bpen: Any = null; store: Any = null; mess: Any = null; memorial: Any = null; pen2: Any = null; bunk: Any = null; study: Any = null; barn: Any = null; hall: Any = null;
  grave: Spot | null = null;
  private spots = new Map<string, Spot[]>(); private scanT = -1e9;
  /** the pacing log's tallies: what the claw and the carrier brought in, and where the carrier's seconds went */
  stats = { mined: {} as Record<string, number>, carrier: {} as Record<string, number> };
  constructor(readonly g: Game, readonly log: (s: string) => void) {
    this.G = g as unknown as Any;
    g.on('hand-mined', (d: { item?: string; by?: string; n?: number }) => { if (String(d?.by).startsWith('CARRIER')) this.carMinedT = this.path.played(); const k = `${d?.item}:${d?.by}`; this.stats.mined[k] = (this.stats.mined[k] ?? 0) + (d?.n ?? 1); });
    g.on('teo-dead', (d: { grave?: Spot | null }) => { this.grave = d?.grave ?? null; this.log(`TEO DIED: grave ${this.grave ? `${this.grave.x.toFixed(0)},${this.grave.z.toFixed(0)}` : 'none'}`); });
    g.on('beast-caught' as never, ((d: { species?: string }) => this.log(`CAUGHT a ${d?.species}`)) as never);
    g.on('room-enclosed', () => this.log('a room is enclosed'));
    // (a rogue episode: what was in the red, and what it did)
    const who = (id: unknown) => { const b = (this.ranch?.beasts as Any[] | undefined)?.find((x) => x.id === id); return b ? `${b.name} (${b.lineageName ?? '?'}, ${b.jobs?.[0] ?? 'no job'}; food ${b.needs.food | 0} rest ${b.needs.rest | 0} comfort ${b.needs.comfort | 0} load ${b.needs.load | 0})` : String(id); };
    g.on('beast-alert' as never, ((d: { id?: unknown }) => this.log(`ROGUE ALERT ${who(d?.id)}`)) as never);
    g.on('beast-wrecked' as never, ((d: { id?: unknown; kind?: string }) => this.log(`ROGUE ${who(d?.id)} unbolted the ${d?.kind}`)) as never);
    g.on('destroyed' as never, ((d: { kind?: string; by?: Any }) => this.log(`ROGUE? a ${d?.kind} destroyed by ${d?.by?.species ?? d?.by?.kind ?? d?.by?.name ?? typeof d?.by}`)) as never);
    g.on('beast-died' as never, ((d: { id?: unknown; cause?: string }) => { const rt = this.ranch?.rtOf?.({ id: d?.id }) ?? [...(this.ranch?.rt?.values?.() ?? [])].find((q: Any) => q.b?.id === d?.id); const by = rt?.c?.lastHitBy ? (this.g.world.creatures as Any[]).find((c) => c.id === rt.c.lastHitBy) : null; this.log(`ROGUE? beast ${d?.id} died (${d?.cause}; ${rt?.c?.dieCause || '-'}, energy ${(rt?.c?.energy ?? -1).toFixed?.(2)}), last hit by ${by ? `${by.faction} ${this.spOf(by) ?? by.sp?.name}` : 'nothing'}`); }) as never);
    g.on('beast-escaped' as never, ((d: { id?: unknown }) => this.log(`ESCAPED ${who(d?.id)}`)) as never);
    for (const ev of ['beast-escaped', 'beast-died', 'beast-tamed', 'beast-born']) g.on(ev as never, ((d: { id?: number; cause?: string }) => this.log(`${ev.slice(6).toUpperCase()}: beast ${d?.id}${d?.cause ? ' (' + d.cause + ')' : ''}`)) as never);
  }
  private once(key: string, s: string) { if (!this.said.has(key)) { this.said.add(key); this.log(s); } }
  get c(): Any { return this.G.colony; }
  get f(): Any { return this.G.factory; }
  get path(): Path { return this.G.path; }
  get ranch(): Any { return ranchOf(this.g); }
  has(id: string) { try { return Math.floor(this.f?.count?.(id) ?? 0); } catch { return 0; } }
  stores() {
    const o: Record<string, number> = {};
    for (const id of ['iron_plate', 'plank', 'wood', 'leaves', 'ore', 'copper_ore', 'iron_ingot', 'copper_ingot', 'gear', 'iron_rod', 'copper_wire', 'gravel', 'fodder', 'fibre', 'neural_tab', 'tissue_sample', 'gene_vial', 'reagent', 'charcoal', 'sand', 'glass']) { const n = this.has(id); if (n) o[id] = n; }
    return o;
  }
  /** where the camera looks at a screenshot minute: [x, z, dist] */
  focus(min: number): [number, number, number] | null {
    const p = this.c?.pod; if (!p) return null;
    const at = (r: Any, d: number): [number, number, number] | null => { if (!r) return null; const b = boundsOf(r.outline); return [b.cx, b.cz, d]; };
    if (min <= 5) return [p.x + 3, p.z + 3, 20];
    if (min <= 15) return at(this.shed, 20) ?? [p.x, p.z, 22];
    if (min <= 24) return at(this.pen, 20) ?? at(this.shed, 22);
    if (min <= 30) return this.grave ? [this.grave.x, this.grave.z, 20] : at(this.pen, 22);
    return [p.x, p.z, 36];
  }
  tick(dt: number) {
    this.thinkT -= dt;
    if (this.thinkT > 0 || !this.c?.ready) return;
    this.thinkT = 2;
    // (every 10 minutes: what each machine is doing, its power grid and its recipe)
    { const t = Math.floor(this.path.played() / 600); if (t !== this.macT) { this.macT = t; this.log(`MACHINES ${(this.f?.buildings as Any[] ?? []).filter((b) => b.def?.power > 0 || b.recipe || b.def?.extract || b.kind === 'cage_trap').map((b) => `${b.kind}:${b.status ?? '?'}${b.note ? '(' + b.note + ')' : ''}${b.kind === 'cage_trap' ? `[bait ${b.inBuf.get('fodder') ?? 0} for ${(b.lureSp ?? []).join('/') || 'any'}${(this.g.world.creatures as Any[]).filter((c) => !c.dead && c.__lure === b.id).map((c) => ' lured ' + this.spOf(c)).join('')}]` : ''}${b.def?.power > 0 ? (b.grid ? '+' : '-') : ''}${b.recipe ? '/' + b.recipe.id : ''}`).join(' ')}${(this.f?.sites?.list as Any[] ?? []).map((st) => ` SITE ${st.kind}:${Object.entries(st.need ?? {}).map(([k, n]) => `${k} ${st.got?.[k] ?? 0}/${n}${st.resv?.[k] ? ' r' + st.resv[k] : ''}`).join(',')}${[...((this.f as Any)?.workers?.L?.live?.values?.() ?? [])].filter((j: Any) => j.site === st).map((j: Any) => ` [${j.act} ${j.item} ${j.n}${j.held ? ' held' : ''}]`).join('')}`).join('')}`); } }
    for (const d of this.c.drones as Any[]) if (d.kind === 'carrier') {
      const src = d.order?.k === 'mine' ? this.c.salvage?.sourceAt?.(d.order.x, d.order.z) : null, what = src ? `:${typeof src === 'string' ? src.slice(0, 18) : src.name ?? src.item}` : '';
      // (a carrier on a mine order that has brought nothing in 90 s, 4 minutes at a winch, is called home: a spent source held it for good)
      const now = this.path.played();
      // (by the spot it works, not the order: a flight home to charge and back makes a new order each time)
      const o = d.order?.k === 'mine' ? d.order : d.resume, key = o ? `${Math.round(o.x)},${Math.round(o.z)}` : '';
      if (key !== this.carOrder) { this.carOrder = key; this.carOrderT = now; }
      const lim = d.working ? 240 : 90;
      if (key && !d.load && now - this.carOrderT > lim && now - this.carMinedT > lim) {
        this.log(`carrier: called off ${what.slice(1) || 'its source'} at ${key} (nothing in ${lim} s)`);
        this.badSpot.set(key, now); this.carOrder = ''; d.resume = null; if (d.order?.k === 'mine') d.order = { k: 'return' };
      }
      const k = d.docked ? (d.battery < d.def.battery - 1 ? 'charge' : 'idle') : `${d.order?.k ?? 'none'}${what}${d.working ? '+w' : ''}`;
      this.stats.carrier[k] = (this.stats.carrier[k] ?? 0) + 2;
    }
    for (const [k, f] of [['salvage', () => this.salvage()], ['claw', () => this.claw()], ['hand', () => this.hand()], ['rooms', () => this.rooms()], ['machines', () => this.machines()], ['industry', () => this.industry()], ['beasts', () => this.beasts()], ['defence', () => this.defence()], ['research', () => this.research()]] as [string, () => void][]) {
      try { f(); } catch (e) { this.once('err-' + k + String(e).slice(0, 40), `bot ${k} error: ${String((e as Error)?.stack ?? e).slice(0, 300)}`); }
    }
  }

  // ---------------------------------------------------------------- the pod's hands
  private salvage() {
    const S = this.c.salvage; if (!S?.wreck) return;
    const left = S.wreck.left?.().length ?? 0;
    if (left && !S.queue.length) { const n = S.all(); this.once('salvage', `SALVAGE WRECK: ${n} pieces queued`); }
  }
  /** what the colony is short of, most wanted first (claw items) */
  private wants(): string[] {
    const p = this.path, w: string[] = [];
    const wood = this.has('wood') + this.has('plank') / 4, leaves = this.has('leaves') + this.has('fodder') * 0.7 + this.has('fibre') * 2;
    const ore = this.has('ore') + this.has('iron_ingot') * 1.5;
    if (wood < 10) w.push('wood');
    if (p.has('hand:fodder') && leaves < 16) w.push('leaves');
    if (ore < 12) w.push('ore');
    if (wood < 40) w.push('wood');
    // (copper: the tabs and the Implant Table, then the lab's benches, the splice rig and the chips)
    if (this.has('copper_ore') + this.has('copper_ingot') * 2 + this.has('copper_wire') < (p.has('sampler') ? 30 : 12)) w.push('copper_ore');
    if (this.has('gravel') < (this.glassNeed() > 0 ? 40 : 20)) w.push('gravel');
    if (p.has('hand:fodder') && leaves < 40) w.push('leaves');
    if (p.has('refinery') && this.has('coal') < 16) w.push('coal');
    if (ore < 40) w.push('ore');
    return [...new Set(w)];
  }
  /** every claw source in the arms' reach, by item (a pod-centred grid, refreshed every 8 s) */
  private scan() {
    const t = this.path.played(); if (t - this.scanT < 8) return; this.scanT = t;
    const S = this.c.salvage, p = this.c.pod, arms = (this.c.arms as Any[]).filter((a) => a.kind === 'manipulator');
    const R = Math.max(6, ...arms.map((a) => a.reach ?? 6)) + 2;
    this.spots.clear();
    for (let x = -R; x <= R; x += 0.6) for (let z = -R; z <= R; z += 0.6) {
      if (x * x + z * z > R * R) continue;
      const s = S.sourceAt(p.x + x, p.z + z); if (typeof s === 'string' || s.k === 'piece') continue;
      const item = s.item as string; let l = this.spots.get(item); if (!l) this.spots.set(item, l = []);
      l.push({ x: p.x + x, z: p.z + z });
    }
  }
  private claw() {
    const S = this.c.salvage; if (!S) return;
    this.scan();
    // an arm works its source until it runs out (an ore seam holds thousands): it is called off when the colony has
    // enough of what it digs, or when something wanted more lies in its reach
    const want = this.wants();
    for (const a of this.c.arms as Any[]) {
      if (a.kind !== 'manipulator' || a.job?.k !== 'mine' || a.controlled) continue;
      const src = S.sourceAt(a.job.x, a.job.z), item = typeof src === 'string' ? null : src.item as string;
      // (a felled tree is one source: its crown's leaves come before the logs under them)
      const rank = item ? want.indexOf(item === 'leaves' && want.includes('wood') ? 'wood' : item) : -1;
      const better = want.findIndex((w) => (this.spots.get(w) ?? []).some((s) => a.inReach(s.x, s.z)));
      if (rank < 0 || (better >= 0 && better < rank)) { S.cancel(a); this.once(`calloff-${a.name}-${item}`, `${a.name}: off the ${item ?? 'spent source'} (${rank < 0 ? 'enough' : want[better] + ' wanted more'})`); }
    }
    const idle = (this.c.arms as Any[]).filter((a) => a.kind === 'manipulator' && !a.job && !a.controlled && a.hp > 0);
    const used: Spot[] = [];
    for (const a of idle) {
      // the wreck first: an arm with a queued piece in its reach takes that (the queue hands it out)
      if ((S.queue as Any[]).some((q) => !q.taken && !q.held && a.inReach(q.x, q.z))) continue;
      for (const item of want) {
        const l = (this.spots.get(item) ?? []).filter((s) => a.inReach(s.x, s.z) && !used.some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 1.2));
        if (!l.length) continue;
        const p = this.c.pod; l.sort((q, r) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(r.x - p.x, r.z - p.z));
        let ok = false;
        // (the nearest spots can all refuse, a trunk under the pod's own skirt: try further out, and say why once)
        let last = '';
        for (const s of l.slice(0, 40)) { const why = S.mineAt(a, s.x, s.z); if (!why) { used.push(s); ok = true; this.once('claw-' + item, `${a.name}: claw on ${item}`); break; } last = why; }
        if (!ok && last) this.once(`claw-no-${item}-${last}`, `${a.name}: no ${item} in reach (${last})`);
        if (ok) break;
      }
    }
    // a tree past the arms' reach: the carrier's winch (only when no site waits on the drones)
    const woodLow = this.has('wood') + this.has('plank') / 4;
    const armsWood = (this.spots.get('wood') ?? []).some((s) => (this.c.arms as Any[]).some((a) => a.kind === 'manipulator' && a.inReach(s.x, s.z)));
    // (only while the carrier is free: a new order restarts its winch stroke, and a tree takes more than one)
    // (and a room's supply flight, rooms/supply.ts, is a move order with the load on the winch: any new order takes it back)
    const carrierBusy = !(this.c.drones as Any[]).some((d) => d.kind === 'carrier' && d.hp > 0 && d.docked && !d.order && !d.steering && !d.cargo && !d.load && !d.loadObj && !d.carrying && !d.resume);
    // (the bait: a cage trap waits on leaf fodder, so a felled crown comes first while the leaves are short)
    const traps = (this.f.buildings as Any[]).filter((b) => b.kind === 'cage_trap' && !b.dead).length + (this.f.sites.list as Any[]).filter((s) => s.kind === 'cage_trap').length;
    // (and the beds' and nests' fibre: two leaves a fibre)
    const herdN = this.herd().length, fibreLow = this.path.has('hand:fibre') && this.path.done('capture') && this.has('fibre') < 8;
    const leafLow = this.path.has('hand:fodder') && traps + herdN > 0 && this.has('leaves') + this.has('fodder') * 0.7 < 12 + herdN * 8 + (fibreLow ? 16 : 0);
    // (a felled crown's leaves are a flight of their own: the carrier leaves the crown to rot unless leaves are wanted)
    const leafWant = leafLow || (this.path.has('hand:fodder') && traps + herdN > 0 && this.has('leaves') + this.has('fodder') * 0.7 < 40);
    for (const d of this.c.drones as Any[]) {
      if (d.kind !== 'carrier' || leafWant) continue;
      const r = d.order?.k === 'mine' ? d.order : d.resume, src = r ? S.sourceAt(r.x, r.z) : null;
      if (!src || typeof src === 'string' || src.item !== 'leaves') continue;
      d.resume = null; if (d.order?.k === 'mine' && !d.load) d.order = { k: 'return' };
      this.once('crown-' + Math.round(r.x) + Math.round(r.z), `carrier: leaves the crown at ${r.x.toFixed(0)},${r.z.toFixed(0)} (no leaves wanted)`);
    }
    // (in order: the herd's next meals, wood when it is nearly out, rock and coal past the arms, the beds' leaves, the
    // wood stock)
    const foodLow = this.path.has('hand:fodder') && herdN > 0 && this.has('leaves') + this.has('fodder') * 0.7 < herdN * 8;
    // (gravel up to 30: the Campfire Forge alone wants 14 and the errand stopped at 12, no forge in the hour)
    const farOk = (it: string) => this.wants().includes(it) && this.has(it) < (it === 'gravel' ? 30 : 12) && !(this.spots.get(it) ?? []).some((s) => (this.c.arms as Any[]).some((a) => a.kind === 'manipulator' && a.inReach(s.x, s.z)));
    if (carrierBusy) return;
    // (the machines' feed first, rooms/supply.ts 3b: a machine starved of inputs the stores hold waits on this same
    // carrier, and the Field Bench sat starved beside 17 ingots for most of the first hour; an errand then only for the
    // herd's meals or the last of the wood)
    const sigAt = (this.c as Any).signalAt?.bind(this.c);
    const feedWait = (this.f.buildings as Any[]).some((b) => {
      if (b.dead || !b.recipe || b.status !== 'starved' || (sigAt && sigAt(b.x, b.z) < 0.9)) return false;
      const ins = Object.entries(b.recipe.in as Record<string, number>);
      return ins.every(([k, n]) => (b.inBuf.get(k) ?? 0) + this.has(k) >= n) && ins.some(([k, n]) => (b.inBuf.get(k) ?? 0) < n && this.has(k) >= 1);
    });
    if (feedWait && !foodLow && woodLow >= 4) return;
    const order: string[] = [];
    if (foodLow) order.push('leaves');
    if (woodLow < 8) order.push('wood');
    // (the gravel first while the lab waits on glass: its sand, and the smelter's own twelve)
    // (and the lab's copper before that: twelve wire, six ore, and the Sequencer waited on them to 0:57)
    if (this.path.done('machine_plate')) order.push(...(this.copperShort() ? ['copper_ore', 'gravel', 'coal'] : this.glassNeed() > this.has('glass') ? ['gravel', 'copper_ore', 'coal'] : ['copper_ore', 'coal', 'gravel']).filter(farOk));
    if (leafLow) order.push('leaves');
    if (!armsWood && (woodLow < 16 || (woodLow < 30 && !(this.f?.sites?.list?.length)))) order.push('wood');
    // (the first errand with a source in the control range)
    for (const it of order) {
      const t = this.treeFar(it === 'wood' ? undefined : it); if (!t) { this.once('far-none-' + it, `carrier: no ${it} in the control range`); continue; }
      const why = S.mineFar(t.x, t.z);
      this.once('far-' + it + why + t.log, why ? `carrier: no ${it} (${why})` : `carrier: winch on ${it === 'wood' ? (t.log ? 'a felled log' : 'a tree') : it === 'leaves' ? (t.log ? 'a crown' : 'a tree') + ' for leaves' : it + ' past the arms'}`);
      if (!why) return;
    }
  }
  /** wood past the arms: a felled log or trunk lying near the pod first (the trees the carrier already cut), else the
   *  nearest standing tree */
  private memoTried = false; private poleWant = false; private macT = -1; private badSpot = new Map<string, number>(); private carOrder = ""; private carOrderT = 0; private carMinedT = 0;
  private farMiss = new Map<string, number>();
  private treeFar(item = 'wood'): (Spot & { log: boolean }) | null {
    // (a miss is remembered for 20 s: the scan is 2,500 probes)
    const now = this.path.played(); if ((this.farMiss.get(item) ?? -1e9) > now - 20) return null;
    const r = this.treeFar0(item); if (!r) this.farMiss.set(item, now);
    return r;
  }
  /** a spot the carrier was called off from in the last 5 minutes (within 2.5 m) */
  private isBad(x: number, z: number) {
    const now = this.path.played();
    for (const [k, t] of this.badSpot) { if (now - t > 300) { this.badSpot.delete(k); continue; } const [bx, bz] = k.split(',').map(Number); if (Math.hypot(bx - x, bz - z) < 2.5) return true; }
    return false;
  }
  private treeFar0(item: string): (Spot & { log: boolean }) | null {
    const S = this.c.salvage, p = this.c.pod;
    let best: (Spot & { log: boolean }) | null = null, bd = 1e9;
    // (out to the edge of the pod's control range: the trees near it are soon all felled)
    // (a seam to 0.9 of the signal, as the drill on it: "no copper_ore in the control range" while its drill was staked)
    const lim = item === 'copper_ore' || item === 'coal' ? 0.9 : 0.99;
    const R = 30, ok = (x: number, z: number) => (this.c.signalAt?.(x, z) ?? 1) >= lim;
    for (let x = -R; x <= R; x += 1.2) for (let z = -R; z <= R; z += 1.2) {
      const d = Math.hypot(x, z); if (d > R || d >= bd || !ok(p.x + x, p.z + z) || this.isBad(p.x + x, p.z + z)) continue;
      const s = S.sourceAt(p.x + x, p.z + z);
      if (typeof s !== 'string' && s.k !== 'tree' && s.k !== 'piece' && s.item === item) { bd = d; best = { x: p.x + x, z: p.z + z, log: true }; }
    }
    if (best || item !== 'wood' && item !== 'leaves') return best;
    const F = this.g.world.flora as unknown as Any;
    F.near(p.x, p.z, R, (i: number) => {
      // (a grown tree: a stump's sapling is left to grow back, V9 pacing round 3)
      if (F.bio[i] < 0.8 || !F.species[F.sp[i]]?.tree || !ok(F.x[i], F.z[i]) || this.isBad(F.x[i], F.z[i])) return;
      const d = Math.hypot(F.x[i] - p.x, F.z[i] - p.z); if (d < bd) { bd = d; best = { x: F.x[i], z: F.z[i], log: false }; }
    });
    return best;
  }
  /** the fabricator: what the next build wants, by hand */
  private hand() {
    const fab = this.c.fab; if (!fab) return;
    // (an order whose inputs went elsewhere in the meantime, a site's share, blocks the queue: drop it)
    if (!fab.cur && fab.queue?.length && fab.stuck && fab.stuck !== 'NO POWER') { this.once('fab-drop-' + fab.queue[0].r?.id + fab.stuck, `fabricator: dropped ${fab.queue[0].r?.id} (${fab.stuck})`); fab.cancel(0); }
    if ((fab.queue?.length ?? 0) + (fab.cur ? 1 : 0) >= 2) return;
    // a Neural Tab for each tame beast with no job (the first to haul; the rest take their own best job)
    const p = this.path, herdN = this.herd().length, noTab = (b: Any) => !b.implants.some((i: Any) => i.id === 'neural_tab');
    // (the first hauler's tab too: a Stiltwool takes the wool job untabbed, so "no job" never asked for one)
    const needTab = this.has('neural_tab') < 1 && this.herd().some((b) => b.tamed && noTab(b) && (!b.jobs?.length || (!this.herd().some((o) => o.jobs?.includes('hauler')) && this.canHaul(this.spB(b)))));
    const want: [string, () => boolean][] = [
      // (once the hauler has its tab, the lab benches' wire is kept back: the crosses' calves took it tab by tab)
      ['neural_tab', () => needTab && this.has('copper_wire') >= 2 + (p.done('hauls') ? this.wireNeed() : 0) && this.has('iron_plate') >= 1],
      // (a catch with no bed is in the red and escapes: the pen's first straw bed before the bait)
      ['fibre', () => p.has('hand:fibre') && !!this.pen && this.inRoom(this.pen, 'straw_bed') < 1 && this.has('fibre') < 4 && this.has('leaves') >= 2],
      // (a little of everything that waits first: a trap's bait, a wall's planks, a door's rod; then the stocks. The
      // fodder the herd eats would otherwise keep the fabricator from ever reaching the planks)
      ['fodder', () => p.has('hand:fodder') && this.has('fodder') < 2 + herdN && this.has('leaves') >= 2],
      // (the lab benches' wire and sand once the lab stands: behind the planks, 27 copper ingots sat unwound at 0:48)
      ['copper_wire', () => this.wireNeed() > this.has('copper_wire') && this.has('copper_ingot') >= 1],
      // (by hand too, three logs for the six: the smelter's site waits on its gravel, then on its ore by the carrier)
      ['copper_ingot', () => this.copperShort(true) && this.has('copper_ore') >= 2 && this.has('wood') >= 1],
      // (and the Sequencer's reagent, a vial each: last in the list, the vials waited on it for a quarter of an hour)
      ['reagent', () => p.has('hand:reagent') && this.count('sequencer') > 0 && !this.path.done('dungbull') && this.has('reagent') < 2 && this.has('charcoal') >= 1 && this.has('leaves') >= 3],
      ['charcoal', () => p.has('hand:reagent') && this.count('sequencer') > 0 && !this.path.done('dungbull') && this.has('reagent') < 2 && this.has('charcoal') < 1 && this.has('wood') >= 1],
      ['sand', () => p.has('hand:sand') && !!this.lab?.done && this.count('smelter') > 0 && this.glassNeed() > this.has('glass') + this.has('sand') && this.has('sand') < 6 && this.has('gravel') >= 2],
      ['planks', () => this.has('plank') < 24 && this.has('wood') >= (this.poleWant ? 3 : 2) && p.done('plates')],
      ['iron_ingot', () => this.has('iron_ingot') < 3 && this.has('ore') >= 2 && this.has('wood') >= 1 && p.done('plates')],
      // (the forge's charcoal: a log is two)
      ['charcoal', () => p.has('hand:charcoal') && ((this.count('campfire_forge') > 0 && this.has('iron_ingot') + this.has('iron_plate') * 2 < 50) || (this.f.buildings as Any[]).some((b) => b.kind === 'burner_drill' && !b.dead && b.on)) && this.has('charcoal') < 4 && this.has('wood') >= 2],
      ['iron_rod', () => this.has('iron_rod') < 3 && this.has('iron_ingot') >= 1 && p.done('plates')],
      // (the pen's straw beds take fibre: before the herd's second helping, or the herd eats the leaves first)
      ['fibre', () => p.has('hand:fibre') && p.done('capture') && this.has('fibre') < (this.bpen || this.bunk ? 16 : 8) && this.has('leaves') >= 2],
      // (the lab's glass: its sand ahead of the stocks, or the smelter waited on it past the hour)
      ['sand', () => p.has('hand:sand') && !!this.lab && this.glassNeed() > this.has('glass') + this.has('sand') && this.has('sand') < 9 && this.has('gravel') >= (this.count('smelter') ? 2 : 14)],
      ['fodder', () => p.has('hand:fodder') && this.has('fodder') < 4 + herdN * 2 && this.has('leaves') >= 2],
      // (the ten plates by hand come before the planks: the shed is staked the moment they are in)
      ['planks', () => this.has('plank') < 40 && this.has('wood') >= (this.poleWant ? 3 : 2) && (p.done('plates') || this.has('ore') < 2)],
      // (the 0:04 lesson first: plates as soon as three ingots are in, the ingots for them next)
      ['iron_plate', () => !p.done('plates') && this.has('iron_ingot') >= 3],
      // (wood is for planks first: the forge burns it only once the planks are stocked or the colony has plenty)
      ['iron_ingot', () => this.has('iron_ingot') < (this.count('campfire_forge') ? 4 : 12) && this.has('ore') >= 2 && (this.has('wood') >= 4 || (this.has('wood') >= 1 && (this.has('plank') >= 24 || !p.done('machine_plate'))))],
      ['copper_ingot', () => this.has('copper_ingot') < 4 && this.has('copper_ore') >= 2 && (this.has('wood') >= 4 || (this.has('wood') >= 1 && this.has('plank') >= 24))],
      ['copper_wire', () => this.has('copper_wire') < Math.max(8, this.wireNeed() + 2) && this.has('copper_ingot') >= 1],
      // (rods before more plates once the lesson is in: doors, troughs, traps and the Implant Table take them)
      ['iron_rod', () => this.has('iron_rod') < 8 && this.has('iron_ingot') >= 1],
      ['iron_plate', () => this.has('iron_plate') < 16 && this.has('iron_ingot') >= 3],
      // (fibre for the beds only once the traps' bait is in hand)
      ['fibre', () => p.has('hand:fibre') && this.has('fibre') < 12 && this.has('leaves') >= 2 && (this.has('fodder') >= 4 || !p.has('cage_trap') || p.done('capture'))],
      ['sand', () => p.has('hand:sand') && this.glassNeed() > this.has('glass') && this.has('sand') < 9 && this.has('gravel') >= (this.count('smelter') ? 2 : 14)],
      ['charcoal', () => p.has('hand:reagent') && this.has('charcoal') < 2 && this.has('wood') >= 2],
      ['reagent', () => p.has('hand:reagent') && this.has('reagent') < 2 && this.has('charcoal') >= 1 && this.has('leaves') >= 3],
      ['gear', () => this.has('gear') < 6 && this.has('iron_ingot') >= 1],
    ];
    for (const [id, ok] of want) {
      if (!ok()) continue;
      const why = fab.order(id, 1);
      if (!why) { this.once('hand-' + id, `fabricator: ${id} by hand`); return; }
      this.once('hand-no-' + id + why, `fabricator: no ${id}: ${why}`);
    }
  }

  // ---------------------------------------------------------------- rooms
  /** a plank room w x d about (dx, dz) from `at` (the pod), the door on the wall facing the pod */
  private room(w: number, d: number, at: Spot, tag: string, must?: ((o: Outline) => boolean) | null, opt: { floor?: boolean; window?: boolean; exact?: boolean } = {}): Any {
    const R = roomsOf(this.g); if (!R) return null;
    // (one room at a time: four staked at Teo's death split the planks four ways and none was done for 13 minutes)
    if (this.roomsBusy()) return null;
    const p = this.c.pod;
    let lastWhy = '';
    for (let k = 0; k < (opt.exact ? 1 : 120); k++) {
      const a = k * 2.399, r = Math.sqrt(k) * 1.5;
      const x = Math.round(at.x + Math.cos(a) * r - w / 2), z = Math.round(at.z + Math.sin(a) * r - d / 2);
      const o: Outline = outline({ x, z, w, d });
      if (must && !must(o)) continue;
      const why = R.siteWhy(o); if (why) { lastWhy = why; continue; }
      const segs = segments(o).filter((s: Any) => s.along > 0 && s.along < s.sideLen - 1);
      let seg: Any = null, bd = 1e9;
      for (const s of segs) { const dd = Math.hypot(s.mx + s.nx - p.x, s.mz + s.nz - p.z); if (dd < bd) { bd = dd; seg = s; } }
      const openings: { kind: string; seg: string }[] = seg && R.openingOk('door') ? [{ kind: 'door', seg: seg.key }] : [];
      // a window on the wall across from the door (the Barn's)
      if (opt.window && seg && R.openingOk('window')) { const far = segs.filter((q: Any) => q.key !== seg.key).sort((q: Any, r: Any) => Math.hypot(r.mx - seg.mx, r.mz - seg.mz) - Math.hypot(q.mx - seg.mx, q.mz - seg.mz))[0]; if (far) openings.push({ kind: 'window', seg: far.key }); }
      const r2 = R.place(o, 'plank', { openings: openings as never, floor: opt.floor ? 'plank' : null });
      if (r2) { this.log(`ROOM ${tag}: ${w}x${d} plank room${opt.floor ? ' (plank floor)' : ''} staked out at ${x},${z}`); return r2; }
    }
    this.once('room-fail-' + tag + lastWhy, `no site for the ${tag} (${lastWhy})`);
    return null;
  }
  /** the first anchor a room can be staked by */
  private roomNear(w: number, d: number, anchors: Spot[], tag: string, must?: ((o: Outline) => boolean) | null, opt: { floor?: boolean; window?: boolean } = {}): Any {
    for (const a of anchors) { const r = this.room(w, d, a, tag, must, opt); if (r) return r; }
    return null;
  }
  private alive(r: Any) { return r && (roomsOf(this.g)?.set.list as unknown[] | undefined)?.includes(r) ? r : null; }
  private rooms() {
    const p = this.path, pod = this.c.pod, at = (dx: number, dz: number) => ({ x: pod.x + dx, z: pod.z + dz });
    for (const k of ['shed', 'work', 'lab', 'pen', 'pen2', 'bpen', 'store', 'mess', 'memorial', 'bunk', 'study', 'barn', 'hall'] as const) this[k] = this.alive(this[k]);
    if (!p.has('room')) return;
    // (the ROOM tool's size cap: 4 x 4 until CI 1, 8 x 8 until CI 3, V9 2.7)
    const max = maxSideFor(p.tier), S = (n: number) => Math.min(n, max);
    // (staked as soon as a first load of planks is in: the drones lay what comes in after)
    if (!this.shed && this.has('plank') >= 8) this.shed = this.room(4, 4, at(9, 6), 'shed');
    if (!this.shed?.done) return;
    // the shed is a workshop: the Field Bench stands in it
    if (p.has('field_bench')) this.furnish(this.shed, ['field_bench']);
    // the work room by the pod (its power): the smelter, then the Implant Table; a plank floor (a lamp makes it a Clinic).
    // (after the pen's trough and a bed: a catch with its needs in the red escapes)
    const nearPod = (o: Outline) => { const b = boundsOf(o); return [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]].every(([x, z]) => Math.hypot(x - pod.x, z - pod.z) <= NEAR_POD); };
    // (the pod stands on uneven ground: each side of it is tried in turn)
    const sides = (r: number) => [at(-r, 0), at(r, 0), at(0, r), at(0, -r)];
    if (p.has('smelter') && !this.work && this.pen?.done && this.inRoom(this.pen, 'trough') && this.inRoom(this.pen, 'straw_bed') && this.has('plank') >= 16) this.work = this.roomNear(S(7), 4, sides(7), 'work room', nearPod);
    // (the Implant Table first; the smelter once the lab wants glass, in the lab or the work room by the pod: in the shed,
    // 13 m out, it stood without power until a pole line, and the poles wait on copper wire)
    if (this.work?.done) this.furnish(this.work, [...(p.has('implant_table') ? ['implant_table'] : []), ...(p.has('lamp') ? ['lamp'] : [])]);
    if (this.glassNeed() > 0 && !this.count('smelter')) this.furnishIn([this.lab, this.work], 'smelter');
    // (15 m out: Teo's grave goes 2 m off the pen toward the pod, and its Memorial wants clear ground there)
    if (p.has('room:pen') && !this.pen && this.has('plank') >= 16) this.pen = this.room(S(7), S(6), at(-15, 10), 'pen');
    if (this.pen?.done) this.furnish(this.pen, ['trough', 'straw_bed', ...(max > 4 ? ['straw_bed'] : [])]);
    // (a plank floor once the beasts wear tabs: a bare plank pen scores 23 comfort against a tab's 25, the herd in the red)
    if (this.pen?.done && !this.pen.floor && p.done('hauls') && this.inRoom(this.pen, 'straw_bed') && this.has('plank') >= 24) { this.pen.setFloor('plank'); this.log('FLOOR: planks in the pen'); }
    // the gene lab by the pod: Sampler, Sequencer, Splice Rig
    // (the CI's rooms first: the storeroom, the Memorial round the grave before the lab takes its ground, the mess hall)
    // (the lab and the breeding pen then come before the mess hall: the Dungbull, 0:55, waits on their benches, the
    // vials and two births, and staked after the mess hall it came at 1:20)
    const ciRooms = !!this.store && (!this.grave || !!this.memorial || this.memoTried);
    if (p.has('sampler') && max >= 7 && !this.lab && ciRooms && this.herd().length && this.has('plank') >= 20) this.lab = this.roomNear(7, 5, [at(0, -7), ...sides(7), at(7, -7), at(-7, -7), at(7, 7), at(-7, 7), ...sides(9)], 'gene lab', nearPod)
      // (else a little further out, a pole line to its benches: the camp round the pod was full at 0:38 and no lab came)
      ?? this.roomNear(7, 5, [...sides(11), at(10, -10), at(-10, -10), at(10, 10), at(-10, 10)], 'gene lab', (o: Outline) => { const b = boundsOf(o); return [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]].every(([x, z]) => Math.hypot(x - pod.x, z - pod.z) <= NEAR_POD + 5); });
    // (the Splice Rig after the Dungbull: the ranch splices at a pairing without it, and its 8 plates, 6 wire and 4 glass
    // held the Sequencer back)
    if (this.lab?.done) this.furnish(this.lab, ['sampler', 'sequencer', ...(p.has('splice_rig') && p.done('dungbull') ? ['splice_rig'] : [])]);
    // after Teo: the breeding pen, a storeroom, a mess hall, the Memorial round his grave
    if (!p.done('teo_dies')) return;
    // (the storeroom and the Memorial fit the 4 x 4 cap: they are the first Colony Index rooms; the breeding pen's
    // nest, trough and two beds wait for CI 1's 8 x 8)
    if (p.has('room:breeding_pen') && max >= 7 && !this.bpen && ciRooms && (this.lab || !p.has('sampler')) && this.has('plank') >= 20) this.bpen = this.room(8, 7, at(-11, -10), 'breeding pen');
    if (this.bpen?.done) this.furnish(this.bpen, ['nest', 'trough', 'straw_bed', 'straw_bed']);
    if (p.has('crate') && !this.store && this.has('plank') >= 20) this.store = this.room(4, 4, at(10, -8), 'storeroom');
    if (this.store?.done) this.furnish(this.store, ['crate', 'crate']);
    if (this.grave && p.has('room:memorial') && !this.memorial && this.store && this.has('plank') >= 24) {
      const g = this.grave;
      // (up to 6 x 6, the grave inside it clear of the walls: the portrait board goes up 1.6 m from it at CI 1, inside too)
      // (every placement with the grave inside, nearest the centre first: the spiral tried four, all on the shed)
      // (and the portrait board inside too: it goes up 1.6 m from the grave at CI 1, research/world.ts memorialBoard)
      const pod = this.c.pod, a = Math.atan2(pod.x - g.x, pod.z - g.z), bx = g.x + Math.sin(a + 1.3) * 1.6, bz = g.z + Math.cos(a + 1.3) * 1.6;
      const inside = (o: Outline) => { const b = boundsOf(o); return [[g.x, g.z], [bx, bz]].every(([x, z]) => x > b.x0 + 0.3 && x < b.x1 - 0.3 && z > b.z0 + 0.3 && z < b.z1 - 0.3); };
      for (const w of [...new Set([S(6), 4])]) {
        const xs: number[] = [], zs: number[] = [];
        for (let x0 = Math.ceil(Math.max(g.x, bx) + 0.3 - w); x0 <= Math.floor(Math.min(g.x, bx) - 0.3); x0++) xs.push(x0);
        for (let z0 = Math.ceil(Math.max(g.z, bz) + 0.3 - w); z0 <= Math.floor(Math.min(g.z, bz) - 0.3); z0++) zs.push(z0);
        const c = xs.flatMap((x0) => zs.map((z0) => [x0, z0])).sort((a, b) => Math.hypot(a[0] + w / 2 - g.x, a[1] + w / 2 - g.z) - Math.hypot(b[0] + w / 2 - g.x, b[1] + w / 2 - g.z));
        for (const [x0, z0] of c) { this.memorial = this.room(w, w, { x: x0 + w / 2, z: z0 + w / 2 }, 'memorial', inside, { exact: true }); if (this.memorial) break; }
        if (this.memorial) break;
      }
      if (!this.memorial && !this.roomsBusy()) this.memoTried = true;
    }
    // (the Mess Hall, two troughs and a crate, fits the 4 x 4 cap: with the storeroom it is CI 1's ten points; the
    // Memorial's portrait board only goes up at CI 1, so it pays after)
    // (after the breeding pen once the cap allows it: the hall took its planks at 0:38 and the pen waited)
    // (and after the works hall once the Constructor is in: staked after the mess hall and the Memorial it came at 1:04,
    // and the N2's assembler, refinery and chip were not done by 1:30)
    if (!this.mess && this.store && (this.bpen || max < 7 || !p.has('room:breeding_pen')) && (this.hall || !p.has('constructor')) && this.has('plank') >= 24) this.mess = this.room(S(6), S(5), at(0, -14), 'mess hall');
    if (this.mess?.done) this.furnish(this.mess, ['trough', 'trough', 'crate']);
    // the big pen once the cap allows (CI 1): 7 x 6 with a plank floor, a trough and three beds; the herd moves in (a
    // 4 x 4 bare pen for three beasts scores 21 comfort against a tab's 25: the haulers were always in the red)
    // (after the breeding pen: its 7 x 6 floor is ninety planks)
    if (max > 4 && p.has('room:pen') && !this.pen2 && this.pen && this.bpen?.done && p.done('dungbull') && this.has('plank') >= 30) this.pen2 = this.room(S(7), S(6), at(-12, 14), 'big pen', null, { floor: true });
    if (this.pen2?.done) {
      this.furnish(this.pen2, ['trough', 'straw_bed', 'straw_bed', 'straw_bed']);
      const R = this.ranch;
      if (R && this.inRoom(this.pen2, 'trough') && this.inRoom(this.pen2, 'straw_bed') >= 2) for (const b of this.herd()) {
        const rt = R.rtOf(b); if (!rt || !b.tamed || b.pregnancy || rt.home === this.pen2.id || (this.bpen && rt.home === this.bpen.id)) continue;
        rt.home = this.pen2.id; this.once('home-' + b.id, `HOME: ${b.name} to the big pen`);
      }
    }
    // the lamps (0:55): a bunkhouse of three beds
    if (p.has('lamp') && !this.bunk && this.mess && this.has('plank') >= 30) this.bunk = this.room(6, 7, at(14, 6), 'bunkhouse');
    if (this.bunk?.done) this.furnish(this.bunk, ['straw_bed', 'straw_bed', 'straw_bed', 'lamp']);
    // the Research Desk (CI 3): a research room of a desk and a shelf
    if (p.has('research_desk') && !this.study && this.has('plank') >= 24) this.study = this.room(6, 4, at(12, -4), 'research room');
    if (this.study?.done) this.furnish(this.study, ['research_desk', 'shelf']);
    // the Barn: a pen with a window, a lamp and a bed each
    if (p.has('room:barn') && p.has('opening:window') && !this.barn && this.bunk && this.has('plank') >= 36) this.barn = this.room(8, 6, at(-14, 18), 'barn', null, { window: true, floor: true });
    if (this.barn?.done) this.furnish(this.barn, ['trough', 'straw_bed', 'straw_bed', 'lamp']);
  }
  private roomsBusy() { return (['shed', 'work', 'lab', 'pen', 'pen2', 'bpen', 'store', 'mess', 'memorial', 'bunk', 'study', 'barn', 'hall'] as const).some((k) => this[k] && !this[k].done); }
  /** the kinds standing (or staked) in a room */
  private inRoom(r: Any, kind: string): number {
    const f = this.f, R = roomsOf(this.g)!;
    let n = 0;
    for (const b of f.buildings as Any[]) if (!b.dead && b.kind === kind && R.set.at(b.x, b.z) === r) n++;
    for (const s of f.sites.list as Any[]) if (s.kind === kind && R.set.at(s.cx + s.fw / 2, s.cz + s.fd / 2) === r) n++;
    return n;
  }
  /** stake the missing furniture inside a finished room (one of each kind per call) */
  private furnish(r: Any, kinds: string[]) {
    const need = new Map<string, number>(); for (const k of kinds) need.set(k, (need.get(k) ?? 0) + 1);
    for (const [k, n] of need) {
      if (!FDEFS[k as FKind] || !this.path.has(k)) continue;
      if (this.inRoom(r, k) >= n) continue;
      const b = boundsOf(r.outline), def = FDEFS[k as FKind], pod = this.c.pod;
      // (a powered machine takes the spot nearest the pod: its plug reaches 7.5 m)
      const spots: [number, number, number, number][] = [];
      for (const rot of [0, 1]) {
        const w = footW(def, rot), d = footD(def, rot);
        for (let z = b.z0; z + d <= b.z1; z++) for (let x = b.x0; x + w <= b.x1; x++) spots.push([x, z, rot, def.power > 0 ? Math.hypot(x + w / 2 - pod.x, z + d / 2 - pod.z) : spots.length]);
      }
      spots.sort((a, c) => a[3] - c[3]);
      let last = '';
      for (const [x, z, rot] of spots) {
        const why = this.f.sites.why(k, x, z, rot) ?? this.f.build?.insideWhy?.(k, x, z, rot); if (why) { last = why; continue; }
        if (this.f.sites.place(k, x, z, rot)) { this.log(`FURNISH ${k} in the ${r.label()}`); last = 'ok'; break; }
      }
      if (last === 'ok') return;
      this.once('furn-' + k + last, `no spot for a ${k} in the ${r.label()}: ${last}`);
    }
  }

  /** a kind in the first of these rooms it fits */
  private furnishIn(rooms: Any[], kind: string) {
    for (const r of rooms) { if (!r?.done) continue; this.furnish(r, [kind]); if (this.count(kind)) return; }
  }

  // ---------------------------------------------------------------- machines (construction sites the drones supply)
  private count(kind: string) { return (this.f.buildings as Any[]).filter((b) => b.kind === kind && !b.dead).length + (this.f.sites.list as Any[]).filter((s) => s.kind === kind).length; }
  site(kind: string, near: Spot, opts: { seam?: boolean; power?: boolean; n?: number } = {}): Any | string | null {
    const f = this.f, S = f?.sites; if (!S || !FDEFS[kind as FKind] || !this.path.has(kind)) return null;
    if (this.count(kind) >= (opts.n ?? 1)) return 'have';
    // (an indoor machine goes in a room: furnish's)
    if (placeClass(kind) === 'indoor') return null;
    const def = FDEFS[kind as FKind], w = footW(def, 0), d = footD(def, 0), pod = this.c.pod, R = roomsOf(this.g);
    let last = '';
    for (let k = 0; k < 240; k++) {
      const a = k * 2.399, r = 1 + Math.sqrt(k) * 1.4;
      const cx = Math.round(near.x + Math.cos(a) * r - w / 2), cz = Math.round(near.z + Math.sin(a) * r - d / 2);
      if (opts.seam && f.seamUnder(cx, cz, w, d) < 0) continue;
      if (opts.power && Math.hypot(cx + w / 2 - pod.x, cz + d / 2 - pod.z) > POWER_R) continue;
      // machines stay clear of the rooms (a room's own furniture is furnish's)
      if (R && R.set.list.some((rm: Any) => { const b = boundsOf(rm.outline); return cx < b.x1 + 1 && cx + w > b.x0 - 1 && cz < b.z1 + 1 && cz + d > b.z0 - 1; })) continue;
      const why = S.why(kind, cx, cz, 0) ?? f.build?.insideWhy?.(kind, cx, cz, 0); if (why) { last = why; continue; }
      const s = S.place(kind, cx, cz, 0);
      if (s) { this.log(`SITE ${kind} staked at ${cx},${cz}`); return s; }
    }
    this.once('site-fail-' + kind + last, `no site for ${kind}: ${last}`);
    return null;
  }
  private machines() {
    const p = this.path, pod = this.c.pod;
    // the bench in the shed hammers plates (the first machine plate), then draws what is short: rods, gears
    // (and rests once the stocks are in: it hammered sixty plates by 0:54, two ingots each, every ingot a log in the forge)
    const bench = !this.path.done('machine_plate') ? 'bench_plate' : this.has('iron_rod') < 8 ? 'bench_rod' : this.has('gear') < 4 && this.has('iron_plate') >= 10 ? 'bench_gear' : this.has('iron_plate') < 30 ? 'bench_plate' : '';
    for (const b of this.f.buildings as Any[]) if (b.kind === 'field_bench' && !b.dead && (b.recipe?.id ?? '') !== bench && (!bench || RECIPE[bench])) { this.f.setRecipe(b, bench ? RECIPE[bench] : null); this.once('bench-' + bench, `FIELD BENCH: ${bench || 'rests'}`); }
    // the Campfire Forge by the pod (no power): ingots from ore and a log beside the fabricator's, from the first gravel
    if (p.has('campfire_forge') && p.done('machine_plate') && (this.count('campfire_forge') || this.has('gravel') >= 14)) {
      this.site('campfire_forge', { x: pod.x - 6, z: pod.z - 5 });
      // (on charcoal: a log by hand is two charcoal, four ingots, where the wood fire takes a log an ingot; the wood
      // fire only while the logs are plenty, and none once the ingots and plates are stocked)
      const ironOk = this.has('iron_ingot') + this.has('iron_plate') * 2 >= 50;
      for (const b of this.f.buildings as Any[]) {
        if (b.kind !== 'campfire_forge' || b.dead) continue;
        // (what is in its hopper counts: the carrier's load leaves the stores, and the recipe flipped back on it)
        const cur = b.recipe?.id ?? '', char = this.has('charcoal') + (b.inBuf.get('charcoal') ?? 0), wood = this.has('wood') + (b.inBuf.get('wood') ?? 0);
        const fid = ironOk ? '' : char >= 1 || (cur === 'forge_iron_charcoal' && this.has('wood') >= 2) ? 'forge_iron_charcoal' : wood >= 8 || (cur === 'forge_iron' && wood >= 1) ? 'forge_iron' : '';
        const now = this.path.played();
        if (cur !== fid && (!fid || RECIPE[fid]) && now - (b.__switchT ?? -1e9) > 30) { b.__switchT = now; this.f.setRecipe(b, fid ? RECIPE[fid] : null); this.once('forge-' + fid, `FORGE: ${fid || 'out'}`); }
      }
    }
    // (a burner drill stops while its seam's ore is stocked: it burned the logs the rooms wanted, 35 copper ore idle)
    for (const b of this.f.buildings as Any[]) {
      if (b.kind !== 'burner_drill' || b.dead) continue;
      const it = (this.f.seams as Any[])?.[b.seam]?.item; if (!it) continue;
      const on = this.has(it) < (b.on ? 24 : 10);
      if (b.on !== on) { b.on = on; this.log(`DRILL ${it}: ${on ? 'on' : 'off'}`); }
    }
    if (p.has('burner_drill') && this.shed?.done) {
      // the copper seam in the control range first: the wreck's 8 wire are two tabs and a pole, and the claws break
      // plenty of iron ore near the pod (the iron seam's drill only while the ore runs short)
      const cu = (this.f.seams as Any[])?.find((s) => s.item === 'copper_ore' && !s.drill && (this.c.signalAt?.(s.x, s.z) ?? 0) >= 0.9);
      const drills = [...(this.f.buildings as Any[]), ...(this.f.sites.list as Any[])].filter((b) => b.kind === 'burner_drill');
      const onCu = cu && drills.some((b) => Math.hypot((b.x ?? b.cx + 1) - cu.x, (b.z ?? b.cz + 1) - cu.z) < 4);
      if (cu && !onCu) this.site('burner_drill', { x: cu.x, z: cu.z }, { seam: true, n: drills.length + 1 });
      const seam = (this.f.seams as Any[])?.filter((s) => s.kind === 'ore' && !s.drill).sort((a, b) => Math.hypot(a.x - pod.x, a.z - pod.z) - Math.hypot(b.x - pod.x, b.z - pod.z))[0];
      if (seam && (!cu || onCu) && drills.length - (onCu ? 1 : 0) < 1 && this.has('ore') < (this.glassNeed() > 0 ? 8 : 30) && Math.hypot(seam.x - pod.x, seam.z - pod.z) < 40) this.site('burner_drill', { x: seam.x, z: seam.z }, { seam: true, n: drills.length + 1 });
    }
    // a powered machine off the grid gets a pole line from the pod (one pole at a time)
    const cold = p.has('pole') ? (this.f.buildings as Any[]).find((b) => !b.dead && b.def?.power > 0 && !b.grid && b.kind !== 'pole' && b.kind !== 'refinery') : null;
    // (a log of wood kept back from the planks for it)
    this.poleWant = !!cold;
    if (cold) { this.once('cold-' + cold.id, `POWER: a pole line to the ${cold.kind}`); this.poleTo({ x: cold.x, z: cold.z }); }
    // the smelter: glass while the lab waits on it, else ingots
    for (const b of this.f.buildings as Any[]) {
      if (b.kind !== 'smelter' || b.dead) continue;
      // (with hysteresis: a batch of sand in its hopper is smelted out before it turns back to ore)
      const sand = this.has('sand') + (b.inBuf.get('sand') ?? 0), short = this.glassNeed() > this.has('glass');
      // (then the lab's copper: its wire is 12, and 74 copper ore sat in the stores at 0:42 while the hand ingots waited on logs)
      const cu = this.has('copper_ore') + (b.inBuf.get('copper_ore') ?? 0), wireShort = this.has('copper_wire') + this.has('copper_ingot') * 2 < this.wireNeed() + 4;
      const want = short && (sand >= (RECIPE.glass?.in.sand ?? 2) || (b.recipe?.id === 'glass' && sand > 0)) ? 'glass' : wireShort && (cu >= 3 || (b.recipe?.id === 'copper_ingot' && cu > 0)) ? 'copper_ingot' : 'iron_ingot';
      // (and at most a switch a minute: a recipe change hands its hopper back to the stores, and it flipped every 2 s)
      const now = this.path.played();
      // (and it keeps to a batch while that is still wanted and its input lasts: glass and copper flipped every minute)
      const keep = (b.recipe?.id === 'glass' && short && sand > 0) || (b.recipe?.id === 'copper_ingot' && wireShort && cu > 0);
      if (!keep && b.recipe?.id !== want && RECIPE[want] && now - (b.__switchT ?? -1e9) > 60) { b.__switchT = now; this.f.setRecipe(b, RECIPE[want]); this.log(`SMELTER: ${want}`); }
    }
  }

  // ---------------------------------------------------------------- the works (CI 1 on): bricks, parts, Bakelite, the N2 chip
  /** a recipe on every machine of a kind (the first whose inputs the stores hold, else the last listed) */
  private recipe(kind: string, ids: string[]) {
    for (const b of this.f.buildings as Any[]) {
      if (b.kind !== kind || b.dead) continue;
      const ok = ids.filter((id) => RECIPE[id]);
      const id = ok.find((r) => Object.entries(RECIPE[r].in as Record<string, number>).every(([k, n]) => this.has(k) + (b.inBuf.get(k) ?? 0) >= (n ?? 0))) ?? ok[ok.length - 1];
      if (id && b.recipe?.id !== id) { this.f.setRecipe(b, RECIPE[id]); this.once(`rcp-${kind}-${id}`, `${kind.toUpperCase()}: ${id}`); }
    }
  }
  private industry() {
    const p = this.path, pod = this.c.pod, at = (dx: number, dz: number) => ({ x: pod.x + dx, z: pod.z + dz });
    if (!p.has('constructor') || !this.store) return;
    // the works hall south of the pod: its first row on the pod's power (the constructor and assembler), the kiln
    // and the refinery (a pole at CI 3) behind
    const near = (o: Outline) => { const b = boundsOf(o); return Math.hypot(b.cx - pod.x, b.z0 - pod.z) <= 8 && Math.hypot(b.cx - pod.x, b.cz - pod.z) <= 12; };
    // (else on any side of the pod within 16 m, on a pole line: south of the pod was "Too steep" in one run and the hall,
    // the N2's assembler and the turrets' ammunition with it, never came)
    const near16 = (o: Outline) => { const b = boundsOf(o); return Math.hypot(b.cx - pod.x, b.cz - pod.z) <= 16; };
    if (!this.hall && this.has('plank') >= 30) this.hall = this.room(Math.min(10, maxSideFor(p.tier)), 8, at(0, 9), 'works hall', near) ?? (this.roomsBusy() ? null : this.roomNear(Math.min(10, maxSideFor(p.tier)), 8, [at(10, 0), at(-10, 0), at(0, -10), at(0, 13)], 'works hall', near16));
    if (this.hall?.done) this.furnish(this.hall, ['assembler', 'constructor', 'kiln', 'refinery'].filter((k) => p.has(k)));
    const built = (k: string) => (this.f.buildings as Any[]).find((b) => b.kind === k && !b.dead);
    // the kiln's earth: an excavator on the pod's power
    if (p.has('excavator') && this.count('kiln')) this.site('excavator', at(-6, 4), { power: true });
    // the refinery's power: a pole between it and the pod
    const ref = built('refinery');
    if (ref && !ref.grid && p.has('pole')) this.site('pole', { x: (ref.x + pod.x) / 2, z: (ref.z + pod.z) / 2 }, { power: true, n: this.count('pole') + 1 });
    // the refinery's water: a pump on the nearest open water, poles out to it from the pod (CI 3)
    if (ref && p.has('pump') && p.has('pole')) {
      const w = this.waterSpot();
      if (w) { const end = this.poleTo(w); if (end) this.site('pump', w, { n: 1 }); }
      else this.once('nowater', 'no open water within 45 m for a pump');
    }
    // what the parts are for: the assembler (30 screws), two motors for the refinery (a rotor and 2 cable each), the
    // N2 chip (a circuit, a vacuum tube, 2 wire)
    const motors = ref || this.count('refinery') ? 0 : Math.max(0, 2 - this.has('motor'));
    const rotors = Math.max(0, motors - this.has('rotor'));
    const screws = (this.count('assembler') ? 0 : 30) + rotors * 10;
    const cable = motors * 2;
    this.recipe('constructor', [...(this.has('screw') < screws ? ['screw'] : []), ...(this.has('cable') < cable ? ['cable'] : []), ...(this.has('iron_rod') < 12 ? ['iron_rod'] : []), ...(this.has('copper_wire') < 10 ? ['copper_wire'] : []), 'iron_plate']);
    const chip = p.has('cortex_chip') && !this.tameWith('cortex_chip') && this.has('cortex_chip') < 1;
    // (the turrets' ammunition first while they are short: the storyteller's raids come 90 s after the guard job)
    const ammo = this.count('turret') > 0 && this.has('ammo') < 24;
    // (Survey Reports for the desk's RP while the Sedative Dart is short: the desk reads only spare tissue, not the gene
    // bank's samples, research/buildings.ts)
    const rpWant = this.count('research_desk') > 0 && !p.has('capture:large') && (this.path as Any).rp + this.has('report') * 5 < 40;
    this.recipe('assembler', [
      ...(ammo ? ['ammo', 'ammo_carbon'] : []),
      ...(chip ? ['cortex_chip'] : []),
      ...(chip && this.has('circuit') < 1 ? ['circuit'] : []),
      ...(rpWant ? ['report'] : []),
      ...(this.has('vacuum_tube') < 1 ? ['vacuum_tube'] : []),
      ...(motors > 0 ? ['motor', 'rotor'] : []),
      'vacuum_tube',
    ]);
    this.recipe('kiln', ['kiln_brick_soil', 'kiln_brick_wood']);
    this.recipe('refinery', ['plastic', 'plastic_carbon']);
  }

  private water: Spot | null | undefined;
  /** the nearest open water to the pod (a pump's spot), found once */
  private waterSpot(): Spot | null {
    if (this.water !== undefined) return this.water;
    const R = this.G.region, pod = this.c.pod; this.water = null;
    for (let r = 6; r <= 45 && !this.water; r += 1.5) for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2, x = pod.x + Math.cos(a) * r, z = pod.z + Math.sin(a) * r;
      if (R.heightAt(x, z) < R.water - 0.4 && this.c.signalAt(x, z) > 0.9) { this.water = { x, z }; this.log(`WATER at ${x.toFixed(0)},${z.toFixed(0)} (${r.toFixed(0)} m)`); break; }
    }
    return this.water;
  }
  /** power poles from the pod out toward a spot, one a call (10 m links): true once the last stands within 6 m of it */
  private poleTo(t: Spot): boolean {
    const pod = this.c.pod, poles = (this.f.buildings as Any[]).filter((b) => b.kind === 'pole' && !b.dead && b.grid);
    if ((this.f.sites.list as Any[]).some((s) => s.kind === 'pole')) return false;
    let from: Spot = pod, bd = Math.hypot(t.x - pod.x, t.z - pod.z);
    for (const q of poles) { const d = Math.hypot(t.x - q.x, t.z - q.z); if (d < bd) { bd = d; from = { x: q.x, z: q.z }; } }
    if (bd <= 6) return true;
    const k = Math.min(8.5, bd - 4) / bd, at = { x: from.x + (t.x - from.x) * k, z: from.z + (t.z - from.z) * k };
    this.site('pole', at, { n: this.count('pole') + 1 });
    return false;
  }
  /** the lab benches' wire not yet in hand (as wire, ingots and, unless `noOre`, ore) */
  copperShort(noOre = false) { return this.wireNeed() > this.has('copper_wire') + this.has('copper_ingot') * 2 + (noOre ? 0 : this.has('copper_ore') * 2); }
  /** copper wire the lab benches still to be built want */
  wireNeed() {
    if (!this.path.has('sampler')) return 0;
    let n = 0; for (const k of ['sampler', 'sequencer', ...(this.path.done('dungbull') ? ['splice_rig'] : [])]) if (!this.count(k)) n += Number(FDEFS[k as FKind]?.cost?.copper_wire ?? 0);
    return n;
  }
  /** glass the lab benches still standing to be built want */
  glassNeed() {
    if (!this.path.has('sampler')) return 0;
    let n = 0; for (const k of ['sampler', 'sequencer', ...(this.path.done('dungbull') ? ['splice_rig'] : [])]) if (!this.count(k)) n += Number(FDEFS[k as FKind]?.cost?.glass ?? 0);
    return n;
  }

  // ---------------------------------------------------------------- beasts
  herd(): Any[] { return this.ranch?.all() ?? []; }
  spB(b: Any): string { try { return bodyOf(b.genome).base; } catch { return '?'; } }
  private spOf(c: Any): string | null { return c?.sp?.design?.beast ?? null; }
  /** the nearest herd of catchable wild beasts (of `sp`, or of any species the colony lacks), by size and distance */
  private herdFor(sp: string | null, have: Set<string>, ok: (sp: string) => boolean = () => true): { sp: string; x: number; z: number } | null {
    const R = this.ranch, pod = this.c.pod; if (!R) return null;
    // (a trap stands in the pod's control range, ~24 m, for the carrier to bait it, and lures from 20 m: herds out to 40 m)
    const wild = (this.g.world.creatures as Any[]).filter((c) => !c.dead && c.faction === 'wild' && !c.__job && R.catchable(c) && (sp ? this.spOf(c) === sp : !have.has(this.spOf(c)!) && ok(this.spOf(c)!)) && Math.hypot(c.x - pod.x, c.z - pod.z) < 44);
    let best: { sp: string; x: number; z: number } | null = null, bd = 1e9;
    for (const c of wild) {
      const s = this.spOf(c)!, n = wild.filter((o) => this.spOf(o) === s && Math.hypot(o.x - c.x, o.z - c.z) < 10).length;
      const d = Math.hypot(c.x - pod.x, c.z - pod.z) - n * 4;
      if (d < bd) { bd = d; best = { sp: s, x: c.x, z: c.z }; }
    }
    return best;
  }
  private haulers = new Map<string, boolean>();
  /** a species whose wild body can haul once it wears a Neural Tab (the first catch's job, the 0:20 row) */
  canHaul(sp: string): boolean {
    let v = this.haulers.get(sp);
    if (v === undefined) { try { v = allowedJobs(scores({ genome: this.ranch.wildGenome(sp, 1), implants: [] } as never), 1).includes('hauler'); } catch { v = false; } this.haulers.set(sp, v); }
    return v;
  }
  /** the species the next trap is for: any first; after Teo the Dungbull's (two Mossbacks and a Gapejaw), then the
   *  newly opened biomes' (lineages and workers for the Colony Index) */
  private wantSpecies(): { sp: string | null; haul?: boolean; list?: string[] } | null {
    const p = this.path, herd = this.herd(), n = (sp: string) => herd.filter((b) => this.spB(b) === sp).length;
    // (the first catches until one can haul: a Woolpuff first stalled the 0:20 row for good)
    if (!p.done('capture')) return { sp: null, haul: true };
    if (!herd.some((b) => this.canHaul(this.spB(b)))) return { sp: null, haul: true };
    // (then straight on to the second kind while the herds are still near: they drift 30-90 m out by 0:30)
    // what the Dungbull and the Fourhand want, in order; the first with a herd in reach is trapped for (the herds wander:
    // a Mossback herd 90 m out held the Gapejaw at 30 m back, and the 0:28 row with it)
    const list: string[] = [];
    // (both Mossbacks first while their herd is near: the second was wanted after the Gapejaw, and by then the herd
    // had wandered out of the traps' reach for the hour)
    // (and a third while the Dungbull is still to come: a pairing that missed waits on the mother's 2:24 and 4:00 rest
    // without one)
    if (n('mossback') < 2 || (!p.done('dungbull') && n('mossback') < 3 && n('gapejaw') >= 1)) list.push('mossback');
    if (n('gapejaw') < 1) list.push('gapejaw');
    // the Deepwood (CI 3): two Knucklers and a Spiracle for the Fourhand (its arms)
    if (p.tier >= 3 && n('knuckler') < 2) list.push('knuckler');
    if (p.tier >= 3 && n('spiracle') < 1) list.push('spiracle');
    const near = list.find((sp) => this.herdFor(sp, new Set()));
    if (near) return { sp: near, list };
    // (the second species, any new kind, when none wanted is in reach)
    if (!p.done('second_species')) return { sp: null };
    if (list.length) return { sp: list[0], list };
    // (more mouths only once the Fields and the Feed Mixer can feed them, 0:55: leaves by hand keep three)
    if (p.done('dungbull') && herd.length < 3 + p.tier) return { sp: null };
    return null;
  }
  private beasts() {
    const p = this.path, R = this.ranch; if (!R) return;
    const herd = this.herd(), have = new Set<string>(herd.map((b) => this.spB(b)));
    // a trap by the herd the colony wants next
    const want = this.wantSpecies();
    if (want && p.has('cage_trap') && this.pen) {
      const traps = (this.f.buildings as Any[]).filter((b) => b.kind === 'cage_trap' && !b.dead);
      const pending = (this.f.sites.list as Any[]).some((s) => s.kind === 'cage_trap');
      const target = want.haul ? this.herdFor(null, new Set(), (s) => this.canHaul(s)) ?? (!p.done('capture') ? this.herdFor(null, have) : null) : want.sp ? this.herdFor(want.sp, have) : this.herdFor(null, have) ?? this.herdFor(null, new Set());
      // (only by a herd of the kind wanted: a trap by another herd came down again at once, ten traps in 20 minutes)
      if (!this.herdFor(want.sp, have)) this.once('noherd-' + want.sp, `no ${want.sp ?? 'new'} herd in reach${target ? ': a ' + target.sp + ' instead' : ''}`);
      // (at most two empty traps stand at once, a new one only where no empty one lures the herd wanted)
      const empty = traps.filter((t) => t.status !== 'blocked');
      if (target && !pending && empty.length < 2 && !empty.some((t) => Math.hypot(t.x - target.x, t.z - target.z) < 16)) {
        const pod = this.c.pod, k = Math.max(1, Math.hypot(target.x - pod.x, target.z - pod.z)), toward = Math.max(Math.min(6, k * 0.3), k - 23);
        const at = { x: target.x + ((pod.x - target.x) / k) * toward, z: target.z + ((pod.z - target.z) / k) * toward };
        const s = this.site('cage_trap', at, { n: traps.length + 1 });
        if (s && typeof s !== 'string') this.log(`TRAP for the ${target.sp} herd at ${target.x.toFixed(0)},${target.z.toFixed(0)}`);
      }
    }
    // the traps lure only the kind wanted (ranch.ts `lureSp`; a herd between the trap and the one wanted got caught
    // instead, again and again); one with no wanted beast within 30 m, or none wanted at all, comes down
    if (p.done('capture') || want) for (const t of (this.f.buildings as Any[]).filter((b) => b.kind === 'cage_trap' && !b.dead && b.status !== 'blocked')) {
      const wild = (this.g.world.creatures as Any[]).filter((c) => !c.dead && c.faction === 'wild' && R.catchable(c));
      const okSp = (sp: string | null) => !!want && !!sp && (want.haul ? this.canHaul(sp) : want.list ? want.list.includes(sp) : want.sp ? sp === want.sp : true);
      if (want) t.lureSp = [...new Set(wild.map((c) => this.spOf(c)).filter((sp) => okSp(sp)))];
      const lured = wild.find((c) => c.__lure === t.id);
      if (lured && !okSp(this.spOf(lured))) { lured.__lure = 0; lured.__job = 0; }
      const now = this.path.played(); t.__born ??= now;
      if (want && (want.sp === null && !want.haul || now - t.__born < 240 || wild.some((c) => okSp(this.spOf(c)) && Math.hypot(c.x - t.x, c.z - t.z) < 40))) continue;
      if (!p.done('capture')) continue;
      this.f.remove(t, true); this.log(`TRAP taken down at ${t.x.toFixed(0)},${t.z.toFixed(0)} (${want ? want.sp ?? 'a hauler' : 'no catch'} wanted, none in 40 m)`);
    }
    // the first tame beast: the Neural Tab, then the hauler job
    const hauler = herd.find((b) => b.jobs?.includes('hauler'));
    // (the first is one that can haul: a haul score of 1 or more once it wears the tab)
    const hauls = (b: Any) => { try { return allowedJobs(scores(b as never), 1).includes('hauler'); } catch { return false; } };
    const first = hauler ?? herd.find((b) => b.tamed && hauls(b) && b.implants.some((i: Any) => i.id === 'neural_tab')) ?? herd.find((b) => b.tamed && hauls(b));
    if (first) {
      const rt = R.rtOf(first), tab = first.implants.some((i: Any) => i.id === 'neural_tab');
      if (rt && !tab && !rt.op && this.has('neural_tab') >= 1 && this.count('implant_table') && (this.f.buildings as Any[]).some((b) => b.kind === 'implant_table' && !b.dead)) {
        const why = R.operate(first.id, 'neural_tab', 'install');
        this.once('op-' + first.id + (why ?? ''), why ? `no implant for ${first.name}: ${why}` : `IMPLANT: ${first.name} to the table for a Neural Tab`);
      }
      if (tab && !hauler) { const ok = setJob(first as never, 'hauler', true); this.once('job-' + first.id + ok, ok ? `JOB: ${first.name} hauls` : `${first.name} cannot haul`); }
    }
    // the others: a Neural Tab each for a tame beast with no job (one at the table at a time)
    if (hauler && this.has('neural_tab') >= 1 && !herd.some((b) => R.rtOf(b)?.op)) {
      const b = herd.find((o) => o !== hauler && o.tamed && !o.jobs?.length && !o.implants.some((i: Any) => i.id === 'neural_tab') && !o.pregnancy);
      if (b) { const why = R.operate(b.id, 'neural_tab', 'install'); this.once('op-' + b.id + (why ?? ''), why ? `no implant for ${b.name}: ${why}` : `IMPLANT: ${b.name} to the table for a Neural Tab`); }
    }
    // the N2 (1:20): the Cortex Chip on a tame beast at the Implant Table, then it minds the assembler
    const n2 = herd.find((b) => b.implants.some((i: Any) => i.id === 'cortex_chip'));
    if (!n2 && this.has('cortex_chip') >= 1 && (this.f.buildings as Any[]).some((b) => b.kind === 'implant_table' && !b.dead) && !herd.some((b) => R.rtOf(b)?.op)) {
      const b = herd.filter((o) => o.tamed && !o.pregnancy && o !== hauler).sort((x, y) => Number(y.implants.some((i: Any) => i.id === 'neural_tab')) - Number(x.implants.some((i: Any) => i.id === 'neural_tab')))[0] ?? hauler;
      if (b) { const why = R.operate(b.id, 'cortex_chip', 'install'); this.once('n2-' + b.id + (why ?? ''), why ? `no Cortex Chip for ${b.name}: ${why}` : `IMPLANT: ${b.name} to the table for the Cortex Chip`); }
    }
    if (n2 && !n2.jobs?.includes('assembler') && !R.rtOf(n2)?.op) { const ok = setJob(n2 as never, 'assembler', true); this.once('n2job-' + n2.id + ok, ok ? `JOB: ${n2.name} minds the assembler (N2)` : `${n2.name} cannot mind the assembler`); }
    this.dungbull();
    this.fourhand();
    this.cross();
  }
  /** a vial of a species' slot: sampled from one of the herd, read at the Sequencer (true once it is in the bank) */
  private vial(sp: string, slot: string, donor: Any): boolean {
    const R = this.ranch, bank = R.bank as { samples: Any[]; vials: Any[]; queue: Any[] };
    if (bank.vials.some((v) => v.sp === sp && v.slot === slot)) return true;
    if (bank.queue.some((q) => bank.samples[q.sample]?.sp === sp && q.slot === slot)) return false;
    const has = (k: string) => (this.f.buildings as Any[]).some((b) => b.kind === k && !b.dead);
    const si = bank.samples.findIndex((s, i) => s.sp === sp && !bank.queue.some((q) => q.sample === i));
    if (si >= 0 && has('sequencer')) { const why = R.sequence(si, slot as never); this.once(`seq-${sp}-${slot}-${why}-${bank.vials.length}`, why ? `no ${slot} vial of the ${sp}: ${why}` : `SEQUENCE: ${sp} ${slot.toUpperCase()}`); return false; }
    if (si < 0 && donor && has('sampler')) {
      const rt = R.rtOf(donor); if (!rt || rt.op || rt.act === 'sample' || rt.act === 'led' || rt.act === 'caged') return false;
      const why = R.sample(donor.id); this.once(`smp-${donor.id}-${why}-${bank.samples.length}`, why ? `no sample of ${donor.name}: ${why}` : `SAMPLE: ${donor.name} (${sp}) to the sampler`);
    }
    return false;
  }
  /** the Fourhand (V9 table 1:50): two Knucklers paired with a Spiracle EXTRA vial, its second pair of arms (beasts/archetypes.ts) */
  private fourhand() {
    const R = this.ranch, p = this.path; if (!p.has('sampler') || p.done('fourhand') || p.tier < 3) return;
    const tame = this.herd().filter((b) => b.tamed), now = R.now ?? 0;
    const knuck = tame.filter((b) => this.spB(b) === 'knuckler'), spir = tame.find((b) => this.spB(b) === 'spiracle');
    if (!this.vial('spiracle', 'extra', spir) || R.rig || this.bpen?.type !== 'breeding_pen') return;
    const ok = knuck.filter((b) => !b.pregnancy && (b.cooldownUntil ?? 0) <= now && !R.rtOf(b)?.op);
    if (ok.length < 2) return;
    const v = (R.bank.vials as Any[]).find((x) => x.sp === 'spiracle' && x.slot === 'extra');
    const why = R.pair(ok[0].id, ok[1].id, [v]);
    this.once(`fh-${ok[0].id}-${ok[1].id}-${why}`, why ? `no Fourhand pairing: ${why}` : `PAIR: ${ok[0].name} x ${ok[1].name} with a Spiracle's arms`);
  }
  /** new lineages (the Colony Index): a cross of two species, or a hybrid with anything, while the rig is free; before
   *  the Dungbull the Mossbacks are its own */
  private cross() {
    // (while the herd is small: each cross is a litter, and the crosses ran the herd to 13 by 1:00, every one on fodder)
    // (and not while the Dungbull's vials are on the way: a cross holds the rig and the pen's trough)
    const R = this.ranch, p = this.path; if (!R || R.rig || this.bpen?.type !== 'breeding_pen' || !p.done('second_species') || this.herd().length >= 6 + p.tier) return;
    // (only while the Dungbull's pairing could go now: held back for want of a Gapejaw, it held every cross back too, and
    // the Colony Index's lineages with them, CI 3 missed by 1:30)
    const bank = R.bank as { vials: Any[] }, moss = this.herd().filter((b) => b.tamed && this.spB(b) === 'mossback').length;
    if (!p.done('dungbull') && this.count('sequencer') > 0 && moss >= 2 && bank.vials.some((v) => v.sp === 'gapejaw' && v.slot === 'torso') && bank.vials.some((v) => v.sp === 'mossback' && v.slot === 'extra')) return;
    const now = R.now ?? 0, dung = p.done('dungbull');
    const ok = this.herd().filter((b) => b.tamed && !b.pregnancy && (b.cooldownUntil ?? 0) <= now && !R.rtOf(b)?.op && (dung || this.spB(b) !== 'mossback') && (p.done('fourhand') || this.spB(b) !== 'knuckler'));
    for (let i = 0; i < ok.length; i++) for (let j = 0; j < ok.length; j++) {
      const m = ok[i], f = ok[j]; if (m === f) continue;
      if (this.spB(m) === this.spB(f) && !(m.gen ?? 0) && !(f.gen ?? 0)) continue;
      const why = R.pair(m.id, f.id, []);
      if (!why) { this.log(`CROSS: ${m.name} (${m.lineageName}) x ${f.name} (${f.lineageName})`); return; }
      this.once(`cross-${m.id}-${f.id}-${why}`, `no cross ${m.name} x ${f.name}: ${why}`);
    }
  }
  private tameWith(imp: string) { return this.herd().some((b) => b.tamed && b.implants.some((i: Any) => i.id === imp)); }
  /** the Dungbull (V9 table 0:55): a Mossback mother and father, a Gapejaw TORSO vial and a Mossback EXTRA (rump) vial
   *  each generation, two generations (beasts/paths.ts); samples from the beasts themselves, read at the Sequencer */
  private dungbull() {
    const R = this.ranch, p = this.path; if (!p.has('sampler')) return;
    const herd = this.herd(), tame = herd.filter((b) => b.tamed);
    const moss = tame.filter((b) => this.spB(b) === 'mossback'), gape = tame.find((b) => this.spB(b) === 'gapejaw');
    const bank = R.bank as { samples: Any[]; vials: Any[]; queue: Any[] };
    const hasV = (sp: string, slot: string) => bank.vials.some((v) => v.sp === sp && v.slot === slot);
    const queued = (sp: string, slot: string) => bank.queue.some((q) => bank.samples[q.sample]?.sp === sp && q.slot === slot);
    const sampler = (this.f.buildings as Any[]).some((b) => b.kind === 'sampler' && !b.dead), seq = (this.f.buildings as Any[]).some((b) => b.kind === 'sequencer' && !b.dead);
    for (const [sp, slot, donor] of [['gapejaw', 'torso', gape], ['mossback', 'extra', moss[0]]] as [string, string, Any][]) {
      if (hasV(sp, slot) || queued(sp, slot)) continue;
      const si = bank.samples.findIndex((s, i) => s.sp === sp && !bank.queue.some((q) => q.sample === i));
      if (si >= 0 && seq) { const why = R.sequence(si, slot as never); this.once(`seq-${sp}-${slot}-${why}-${bank.vials.length}`, why ? `no ${slot} vial of the ${sp}: ${why}` : `SEQUENCE: ${sp} ${slot.toUpperCase()}`); continue; }
      if (si < 0 && donor && sampler) {
        const rt = R.rtOf(donor); if (!rt || rt.op || rt.act === 'sample' || rt.act === 'led' || rt.act === 'caged') continue;
        const why = R.sample(donor.id); this.once(`smp-${donor.id}-${why}-${bank.samples.length}`, why ? `no sample of ${donor.name}: ${why}` : `SAMPLE: ${donor.name} (${sp}) to the sampler`);
      }
    }
    if (bank.queue.length && this.has('reagent') < 1) this.once('noreagent-' + bank.queue.length + '-' + bank.vials.length, `no reagent for the Sequencer (${bank.queue.length} queued, ${bank.vials.length} vials)`);
    // the pairing: two Mossback adults, the mother the one furthest along (the Gapejaw torso shown, the most rumps)
    if (R.rig || this.bpen?.type !== 'breeding_pen' || !hasV('gapejaw', 'torso') || !hasV('mossback', 'extra')) return;
    const score = (b: Any) => { try { const X = expressed(b.genome); return (X.torso.sp === 'gapejaw' ? 10 : 0) + rumpsOf(X.extra); } catch { return 0; } };
    const ok = moss.filter((b) => !b.pregnancy && (b.cooldownUntil ?? 0) <= (R.now ?? 0)).sort((a, b) => score(b) - score(a));
    const m = ok[0], f = ok.find((o) => o !== m && score(o) < 10) ?? ok[1];
    if (!m || !f) return;
    const vials = [bank.vials.find((v) => v.sp === 'gapejaw' && v.slot === 'torso'), bank.vials.find((v) => v.sp === 'mossback' && v.slot === 'extra')];
    const why = R.pair(m.id, f.id, vials);
    this.once(`pair-${m.id}-${f.id}-${why}`, why ? `no pairing ${m.name} x ${f.name}: ${why}` : `PAIR: ${m.name} x ${f.name} with a Gapejaw torso and a Mossback rump`);
  }

  // ---------------------------------------------------------------- the defence (V9 pacing round 3)
  /** once the guard job opens (the storyteller's first raid is 90 s behind it): two turrets on the pod's power, fed
   *  ammunition from the assembler (industry's recipe list) */
  private defence() {
    const p = this.path, pod = this.c.pod; if (!p.has('turret')) return;
    this.site('turret', { x: pod.x + 5, z: pod.z - 5 }, { power: true, n: 2 });
  }

  // ---------------------------------------------------------------- the Research Desk: RP nodes in the PATH's order
  private research() {
    const p = this.path; if (!p.has('sys:rp')) return;
    // (the Sedative Dart first: the Fourhand's Knucklers are large beasts, and the cheaper nodes ahead of it spent the RP)
    for (const n of p.has('capture:large') ? NODES : NODES.filter((q) => q.id === 'sedative_dart')) {
      if (!n.gate.rp || p.state(n.id) !== 'open') continue;
      const why = p.unlock(n.id);
      this.once('rp-' + n.id + why, why ? `RP: no ${n.name}: ${why}` : `RP: bought ${n.name} (${n.gate.rp} RP)`);
      return;
    }
  }
}
