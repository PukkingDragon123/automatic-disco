// THE AUTOPLAY PLAYER (research/autoplay.ts drives it): what a steady first-time player does, through the same calls
// the player's clicks make. It thinks every 2 game seconds:
//   hands     idle claw arms work the nearest source of what the colony is short of (a wreck piece first, then trees,
//             a felled tree's logs and crown, ore and copper seams, loose rock for gravel); the fabricator works by
//             hand (ingots, plates, planks, rods, gears, wire, leaf fodder and fibre, the Neural Tab)
//   rooms     a plank shed, a pen (trough, straw bed), a breeding pen (nest, trough, 2 beds), a storeroom (2 crates),
//             a mess hall (2 troughs, a crate) and the Memorial round Teo's grave, each once its PATH row is open
//   machines  the Field Bench (hammered plates: the first machine plate), a burner drill on an ore seam, the smelter,
//             the lab benches by the pod (they need its power)
//   beasts    a Cage Trap by the nearest herd of a species the colony lacks (bait: leaf fodder), the catch led to the
//             pen and tamed, then a Neural Tab on the Implant Table and the hauler job; samples, vials and pairings
//             at the lab once it stands
// Every row of the table is met by these acts; nothing is stocked, granted or skipped.
import type { Game } from '../game/game';
import type { Path } from './path';
import { NODES } from './path';
import { roomsOf } from '../rooms/system';
import { outline, segments, boundsOf, type Outline } from '../rooms/grid';
import { ranchOf } from '../beasts/ranch';
import { setJob } from '../beasts/beast';
import { bodyOf } from '../beasts/pheno';
import { FDEFS, footW, footD, type FKind } from '../factory/defs';
import { RECIPE } from '../factory/recipes';

type Any = Record<string, any>;
export interface Spot { x: number; z: number }
/** the pod's own power reaches a building this far from it (factory.ts PLUG_REACH + a little) */
const POWER_R = 8.5;

export class Bot {
  private G: Any; private thinkT = 0; private said = new Set<string>();
  shed: Any = null; pen: Any = null; bpen: Any = null; store: Any = null; mess: Any = null; memorial: Any = null;
  grave: Spot | null = null;
  private spots = new Map<string, Spot[]>(); private scanT = -1e9;
  constructor(readonly g: Game, readonly log: (s: string) => void) {
    this.G = g as unknown as Any;
    g.on('teo-dead', (d: { grave?: Spot | null }) => { this.grave = d?.grave ?? null; this.log(`TEO DIED: grave ${this.grave ? `${this.grave.x.toFixed(0)},${this.grave.z.toFixed(0)}` : 'none'}`); });
    g.on('beast-caught' as never, ((d: { species?: string }) => this.log(`CAUGHT a ${d?.species}`)) as never);
    g.on('room-enclosed', () => this.log('a room is enclosed'));
  }
  private once(key: string, s: string) { if (!this.said.has(key)) { this.said.add(key); this.log(s); } }
  get c(): Any { return this.G.colony; }
  get f(): Any { return this.G.factory; }
  get path(): Path { return this.G.path; }
  get ranch(): Any { return ranchOf(this.g); }
  has(id: string) { try { return Math.floor(this.f?.count?.(id) ?? 0); } catch { return 0; } }
  stores() {
    const o: Record<string, number> = {};
    for (const id of ['iron_plate', 'plank', 'wood', 'leaves', 'ore', 'copper_ore', 'iron_ingot', 'copper_ingot', 'gear', 'iron_rod', 'copper_wire', 'gravel', 'fodder', 'fibre', 'neural_tab', 'tissue_sample', 'gene_vial']) { const n = this.has(id); if (n) o[id] = n; }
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
    for (const [k, f] of [['salvage', () => this.salvage()], ['claw', () => this.claw()], ['hand', () => this.hand()], ['rooms', () => this.rooms()], ['machines', () => this.machines()], ['beasts', () => this.beasts()], ['research', () => this.research()]] as [string, () => void][]) {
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
    const wood = this.has('wood') + this.has('plank') / 4, leaves = this.has('leaves') + this.has('fodder') * 4 + this.has('fibre') * 2;
    const ore = this.has('ore') + this.has('iron_ingot') * 1.5;
    if (wood < 10) w.push('wood');
    if (p.has('hand:fodder') && leaves < 16) w.push('leaves');
    if (ore < 12) w.push('ore');
    if (wood < 40) w.push('wood');
    if (this.has('copper_ore') + this.has('copper_ingot') * 2 + this.has('copper_wire') < 12) w.push('copper_ore');
    if (this.has('gravel') < 30) w.push('gravel');
    if (p.has('hand:fodder') && leaves < 40) w.push('leaves');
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
    const idle = (this.c.arms as Any[]).filter((a) => a.kind === 'manipulator' && !a.job && !a.controlled && a.hp > 0);
    if (!idle.length) return;
    // the wreck first: the arms strip it while pieces are left in reach
    if ((S.wreck?.left?.().length ?? 0) > 0 && S.queue.length) return;
    this.scan();
    const used: Spot[] = [];
    for (const a of idle) {
      for (const item of this.wants()) {
        const l = (this.spots.get(item) ?? []).filter((s) => a.inReach(s.x, s.z) && !used.some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 1.2));
        if (!l.length) continue;
        const p = this.c.pod; l.sort((q, r) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(r.x - p.x, r.z - p.z));
        let ok = false;
        for (const s of l.slice(0, 4)) { const why = S.mineAt(a, s.x, s.z); if (!why) { used.push(s); ok = true; this.once('claw-' + item, `${a.name}: claw on ${item}`); break; } }
        if (ok) break;
      }
    }
    // a tree past the arms' reach: the carrier's winch (only when no site waits on the drones)
    if (!this.spots.get('wood')?.length && this.has('wood') < 6 && !(this.f?.sites?.list?.length)) {
      const t = this.treeFar(); if (t) { const why = S.mineFar(t.x, t.z); if (!why) this.once('far-wood', 'carrier: winch on a tree past the arms'); }
    }
  }
  private treeFar(): Spot | null {
    const F = this.g.world.flora as unknown as Any, p = this.c.pod; let best: Spot | null = null, bd = 1e9;
    F.near(p.x, p.z, 22, (i: number) => {
      if (F.bio[i] < 0.35 || !F.species[F.sp[i]]?.tree) return;
      const d = Math.hypot(F.x[i] - p.x, F.z[i] - p.z); if (d < bd) { bd = d; best = { x: F.x[i], z: F.z[i] }; }
    });
    return best;
  }
  /** the fabricator: what the next build wants, by hand */
  private hand() {
    const fab = this.c.fab; if (!fab) return;
    if ((fab.queue?.length ?? 0) + (fab.cur ? 1 : 0) >= 2) return;
    const p = this.path, needTab = this.tameWithout('neural_tab') && this.has('neural_tab') < 1;
    const want: [string, () => boolean][] = [
      ['neural_tab', () => needTab && this.has('copper_wire') >= 2 && this.has('iron_plate') >= 1],
      ['fodder', () => p.has('hand:fodder') && this.has('fodder') < 8 && this.has('leaves') >= 4],
      ['planks', () => this.has('plank') < 40 && this.has('wood') >= 2],
      ['iron_ingot', () => this.has('iron_ingot') < 12 && this.has('ore') >= 2 && this.has('wood') >= 1],
      ['copper_ingot', () => this.has('copper_ingot') < 4 && this.has('copper_ore') >= 2 && this.has('wood') >= 1],
      ['copper_wire', () => this.has('copper_wire') < 8 && this.has('copper_ingot') >= 1],
      ['iron_plate', () => this.has('iron_plate') < 16 && this.has('iron_ingot') >= 3],
      ['iron_rod', () => this.has('iron_rod') < 8 && this.has('iron_ingot') >= 1],
      ['fibre', () => p.has('hand:fibre') && this.has('fibre') < 12 && this.has('leaves') >= 2],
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
  private room(w: number, d: number, at: Spot, tag: string, must?: (o: Outline) => boolean): Any {
    const R = roomsOf(this.g); if (!R) return null;
    const p = this.c.pod;
    let lastWhy = '';
    for (let k = 0; k < 120; k++) {
      const a = k * 2.399, r = Math.sqrt(k) * 1.5;
      const x = Math.round(at.x + Math.cos(a) * r - w / 2), z = Math.round(at.z + Math.sin(a) * r - d / 2);
      const o: Outline = outline({ x, z, w, d });
      if (must && !must(o)) continue;
      const why = R.siteWhy(o); if (why) { lastWhy = why; continue; }
      const segs = segments(o).filter((s: Any) => s.along > 0 && s.along < s.sideLen - 1);
      let seg: Any = null, bd = 1e9;
      for (const s of segs) { const dd = Math.hypot(s.mx + s.nx - p.x, s.mz + s.nz - p.z); if (dd < bd) { bd = dd; seg = s; } }
      const r2 = R.place(o, 'plank', { openings: seg && R.openingOk('door') ? [{ kind: 'door', seg: seg.key }] as never : [] });
      if (r2) { this.log(`ROOM ${tag}: ${w}x${d} plank room staked out at ${x},${z}`); return r2; }
    }
    this.once('room-fail-' + tag + lastWhy, `no site for the ${tag} (${lastWhy})`);
    return null;
  }
  private alive(r: Any) { return r && (roomsOf(this.g)?.set.list as unknown[] | undefined)?.includes(r) ? r : null; }
  private rooms() {
    const p = this.path, pod = this.c.pod, at = (dx: number, dz: number) => ({ x: pod.x + dx, z: pod.z + dz });
    this.shed = this.alive(this.shed); this.pen = this.alive(this.pen); this.bpen = this.alive(this.bpen);
    if (!p.has('room')) return;
    if (!this.shed && this.has('plank') >= 20) this.shed = this.room(4, 4, at(9, 6), 'shed');
    if (!this.shed?.done) return;
    // the shed is a workshop: the Field Bench stands in it
    if (p.has('field_bench')) this.furnish(this.shed, ['field_bench']);
    if (p.has('room:pen') && !this.pen && this.has('plank') >= 24) this.pen = this.room(6, 5, at(-10, 8), 'pen');
    if (this.pen?.done) this.furnish(this.pen, ['trough', 'straw_bed']);
    // after Teo: the breeding pen, a storeroom, a mess hall, the Memorial round his grave
    if (!p.done('teo_dies')) return;
    if (p.has('room:breeding_pen') && !this.bpen && this.has('plank') >= 30) this.bpen = this.room(7, 6, at(-10, -9), 'breeding pen');
    if (this.bpen?.done) this.furnish(this.bpen, ['nest', 'trough', 'straw_bed', 'straw_bed']);
    if (p.has('crate') && !this.store && this.bpen && this.has('plank') >= 20) this.store = this.room(4, 4, at(10, -8), 'storeroom');
    if (this.store?.done) this.furnish(this.store, ['crate', 'crate']);
    if (this.grave && p.has('room:memorial') && !this.memorial && this.store && this.has('plank') >= 24) {
      const g = this.grave;
      // (6 x 6, the grave in its middle: the portrait board goes up 1.6 m from it at CI 1, inside too)
      this.memorial = this.room(6, 6, g, 'memorial', (o) => { const b = boundsOf(o); return g.x > b.x0 + 2 && g.x < b.x1 - 2 && g.z > b.z0 + 2 && g.z < b.z1 - 2; });
    }
    if (p.tier >= 1 && !this.mess && this.memorial && this.has('plank') >= 30) this.mess = this.room(6, 5, at(0, -14), 'mess hall');
    if (this.mess?.done) this.furnish(this.mess, ['trough', 'trough', 'crate']);
  }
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
      const b = boundsOf(r.outline), def = FDEFS[k as FKind];
      let last = '';
      for (const rot of [0, 1]) {
        const w = footW(def, rot), d = footD(def, rot);
        for (let z = b.z0 + 1; z + d <= b.z1 - 1 && !last.startsWith('ok'); z++) for (let x = b.x0 + 1; x + w <= b.x1 - 1; x++) {
          const why = this.f.sites.why(k, x, z, rot); if (why) { last = why; continue; }
          if (this.f.sites.place(k, x, z, rot)) { this.log(`FURNISH ${k} in the ${r.label()}`); last = 'ok'; break; }
        }
        if (last === 'ok') break;
      }
      if (last !== 'ok') this.once('furn-' + k + last, `no spot for a ${k} in the ${r.label()}: ${last}`);
      return;
    }
  }

  // ---------------------------------------------------------------- machines (construction sites the drones supply)
  private count(kind: string) { return (this.f.buildings as Any[]).filter((b) => b.kind === kind && !b.dead).length + (this.f.sites.list as Any[]).filter((s) => s.kind === kind).length; }
  site(kind: string, near: Spot, opts: { seam?: boolean; power?: boolean; n?: number } = {}): Any | string | null {
    const f = this.f, S = f?.sites; if (!S || !FDEFS[kind as FKind] || !this.path.has(kind)) return null;
    if (this.count(kind) >= (opts.n ?? 1)) return 'have';
    const def = FDEFS[kind as FKind], w = footW(def, 0), d = footD(def, 0), pod = this.c.pod, R = roomsOf(this.g);
    let last = '';
    for (let k = 0; k < 240; k++) {
      const a = k * 2.399, r = 1 + Math.sqrt(k) * 1.4;
      const cx = Math.round(near.x + Math.cos(a) * r - w / 2), cz = Math.round(near.z + Math.sin(a) * r - d / 2);
      if (opts.seam && f.seamUnder(cx, cz, w, d) < 0) continue;
      if (opts.power && Math.hypot(cx + w / 2 - pod.x, cz + d / 2 - pod.z) > POWER_R) continue;
      // machines stay clear of the rooms (a room's own furniture is furnish's)
      if (R && R.set.list.some((rm: Any) => { const b = boundsOf(rm.outline); return cx < b.x1 + 1 && cx + w > b.x0 - 1 && cz < b.z1 + 1 && cz + d > b.z0 - 1; })) continue;
      const why = S.why(kind, cx, cz, 0); if (why) { last = why; continue; }
      const s = S.place(kind, cx, cz, 0);
      if (s) { this.log(`SITE ${kind} staked at ${cx},${cz}`); return s; }
    }
    this.once('site-fail-' + kind + last, `no site for ${kind}: ${last}`);
    return null;
  }
  private machines() {
    const p = this.path, pod = this.c.pod;
    // the bench in the shed hammers plates: the first machine plate
    for (const b of this.f.buildings as Any[]) if (b.kind === 'field_bench' && !b.dead && b.recipe?.id !== 'bench_plate' && RECIPE.bench_plate) { this.f.setRecipe(b, RECIPE.bench_plate); this.log('FIELD BENCH: hammered plates'); }
    if (p.has('burner_drill') && this.shed?.done) {
      const seam = (this.f.seams as Any[])?.filter((s) => s.kind === 'ore' && !s.drill).sort((a, b) => Math.hypot(a.x - pod.x, a.z - pod.z) - Math.hypot(b.x - pod.x, b.z - pod.z))[0];
      if (seam && Math.hypot(seam.x - pod.x, seam.z - pod.z) < 40) this.site('burner_drill', { x: seam.x, z: seam.z }, { seam: true });
    }
    if (p.has('smelter') && this.shed?.done) this.site('smelter', { x: pod.x - 6, z: pod.z + 6 }, { power: true });
    // the lab: by the pod, on its power
    if (p.has('implant_table') && this.pen) this.site('implant_table', { x: pod.x + 5, z: pod.z - 5 }, { power: true });
    if (p.has('sampler') && this.herd().length) { this.site('sampler', { x: pod.x - 5, z: pod.z - 5 }, { power: true }); this.site('sequencer', { x: pod.x - 6, z: pod.z - 3 }, { power: true }); }
    if (p.has('splice_rig') && this.count('sequencer')) this.site('splice_rig', { x: pod.x + 6, z: pod.z + 3 }, { power: true });
  }

  // ---------------------------------------------------------------- beasts
  herd(): Any[] { return this.ranch?.all() ?? []; }
  spB(b: Any): string { try { return bodyOf(b.genome).base; } catch { return '?'; } }
  private tameWithout(imp: string) { return this.herd().some((b) => b.tamed && !b.implants.some((i: Any) => i.id === imp)); }
  private spOf(c: Any): string | null { return c?.sp?.design?.beast ?? null; }
  /** the nearest herd (3+ catchable wild beasts within 10 m of each other) of a species the colony lacks */
  private herdFor(have: Set<string>): { sp: string; x: number; z: number } | null {
    const R = this.ranch, pod = this.c.pod; if (!R) return null;
    const wild = (this.g.world.creatures as Any[]).filter((c) => !c.dead && c.faction === 'wild' && !c.__job && R.catchable(c) && !have.has(this.spOf(c)!) && Math.hypot(c.x - pod.x, c.z - pod.z) < 70);
    let best: { sp: string; x: number; z: number } | null = null, bd = 1e9;
    for (const c of wild) {
      const sp = this.spOf(c)!, n = wild.filter((o) => this.spOf(o) === sp && Math.hypot(o.x - c.x, o.z - c.z) < 10).length;
      const d = Math.hypot(c.x - pod.x, c.z - pod.z) - n * 3;
      if (d < bd) { bd = d; best = { sp, x: c.x, z: c.z }; }
    }
    return best;
  }
  private beasts() {
    const p = this.path, R = this.ranch; if (!R) return;
    const herd = this.herd(), have = new Set<string>(herd.map((b) => this.spB(b)));
    // a trap by the herd of a species the colony lacks: the first catch, then the second species
    const wantMore = !p.done('capture') || (p.done('teo_dies') && have.size < 2) || (p.has('splice_rig') && herd.length < 4);
    if (p.has('cage_trap') && this.pen?.done && wantMore) {
      const traps = (this.f.buildings as Any[]).filter((b) => b.kind === 'cage_trap' && !b.dead);
      const pending = (this.f.sites.list as Any[]).some((s) => s.kind === 'cage_trap');
      const target = this.herdFor(have.size < 2 ? have : new Set());
      if (target && !pending && !traps.some((t) => Math.hypot(t.x - target.x, t.z - target.z) < 12)) {
        if (traps.length < 2 || !traps.some((t) => t.status !== 'starved')) {
          const pod = this.c.pod, k = Math.hypot(target.x - pod.x, target.z - pod.z), toward = Math.min(7, k * 0.3);
          const at = { x: target.x + ((pod.x - target.x) / k) * toward, z: target.z + ((pod.z - target.z) / k) * toward };
          const s = this.site('cage_trap', at, { n: traps.length + 1 });
          if (s && typeof s !== 'string') this.log(`TRAP for the ${target.sp} herd at ${target.x.toFixed(0)},${target.z.toFixed(0)}`);
        }
      }
    }
    // each tame beast: the Neural Tab, then the hauler job (the first one hauls)
    for (const b of herd) {
      const rt = R.rtOf(b); if (!rt || !b.tamed) continue;
      const tab = b.implants.some((i: Any) => i.id === 'neural_tab');
      if (!tab && !rt.op && this.has('neural_tab') >= 1 && this.count('implant_table')) {
        const why = R.operate(b.id, 'neural_tab', 'install');
        this.once('op-' + b.id + (why ?? ''), why ? `no implant for ${b.name}: ${why}` : `IMPLANT: ${b.name} to the table for a Neural Tab`);
      }
      if (tab && !b.jobs.includes('hauler') && !herd.some((o) => o !== b && o.jobs?.includes('hauler'))) {
        const ok = setJob(b as never, 'hauler', true);
        this.once('job-' + b.id + ok, ok ? `JOB: ${b.name} hauls` : `${b.name} cannot haul`);
      }
    }
    // the lab: a sample of every species, then two tame adults of a species paired in the breeding pen
    if (this.count('sampler') && (this.f.buildings as Any[]).some((b) => b.kind === 'sampler' && !b.dead)) {
      const sampled = new Set((R.bank?.samples ?? []).map((s: Any) => s.sp));
      const b = herd.find((x) => x.tamed && !sampled.has(this.spB(x)) && !R.rtOf(x)?.op && R.rtOf(x)?.act !== 'sample');
      if (b) { const why = R.sample(b.id); this.once('smp-' + b.id + why, why ? `no sample of ${b.name}: ${why}` : `SAMPLE: ${b.name} to the sampler`); }
    }
    if (p.has('room:breeding_pen') && this.bpen?.type === 'breeding_pen' && !R.rig) {
      const adults = herd.filter((b) => b.tamed && !b.pregnancy);
      for (const m of adults) {
        const fa = adults.find((o) => o !== m && this.spB(o) === this.spB(m));
        if (!fa) continue;
        const why = R.pair(m.id, fa.id, []);
        this.once('pair-' + m.id + fa.id + why, why ? `no pairing ${m.name} x ${fa.name}: ${why}` : `PAIR: ${m.name} x ${fa.name}`);
        if (!why) break;
      }
    }
  }

  // ---------------------------------------------------------------- the Research Desk: RP nodes in the PATH's order
  private research() {
    const p = this.path; if (!p.has('sys:rp')) return;
    for (const n of NODES) {
      if (!n.gate.rp || p.state(n.id) !== 'open') continue;
      const why = p.unlock(n.id);
      this.once('rp-' + n.id + why, why ? `RP: no ${n.name}: ${why}` : `RP: bought ${n.name} (${n.gate.rp} RP)`);
      return;
    }
  }
}
