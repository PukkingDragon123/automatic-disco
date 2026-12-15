// THE POD FABRICATOR (V9 2.1, 2.5): Unit 07 makes by hand, in the pod, what the first two benches make, at three
// times the machine's time: the CAMPFIRE FORGE recipes (ore and a log for the fire to ingots, charcoal) and the FIELD
// BENCH recipes (ingot to plate, rod, gear, wire; screws; a log to 4 planks; the N1 NEURAL TAB in its own 10 s). Every input comes out
// of the stores when a craft starts and every output goes into the hold when it ends: nothing from nothing.
// A queue of orders runs one craft at a time while the pod has power; the panel is fabPanel.ts (key C, or the pod's
// FABRICATOR key). The progression agent may gate recipes with `setGate(fn)`.
import * as THREE from 'three';
import type { Colony } from './colony';
import { ITEMS } from '../factory/items';
import { RECIPE } from '../factory/recipes';
import { sfx } from '../audio/audio';
import { vfx2d } from '../game/vfx2d';
import { floatText } from '../ui/floatText';

/** hand work takes this many times the machine's time (V9 2.1) */
export const HAND_X = 3;
export type Bench = 'forge' | 'bench';
export const BENCH_NAME: Record<Bench, string> = { forge: 'Campfire Forge', bench: 'Field Bench' };
export interface HandRecipe {
  id: string; name: string; bench: Bench;
  in: Readonly<Record<string, number>>; out: Readonly<Record<string, number>>;
  /** seconds by hand */
  t: number;
  /** the machine's seconds it is 3x of (null: a hand-only recipe with its own time) */
  machine: number | null;
}
/** a hand recipe: `machine` is the machine recipe whose time (x3) it takes, or seconds; `hand` overrides the time */
const H = (id: string, bench: Bench, name: string, inp: Record<string, number>, out: Record<string, number>, machine: string | number, hand?: number): HandRecipe => {
  const mt = typeof machine === 'string' ? RECIPE[machine]?.t ?? 3 : machine;
  return { id, bench, name, in: Object.freeze(inp), out: Object.freeze(out), t: hand ?? mt * HAND_X, machine: hand !== undefined ? null : mt };
};
export const HAND_RECIPES: HandRecipe[] = [
  // the Campfire Forge: a log for the fire, ore in the crucible (two ingots a firing), charcoal in the clamp
  H('iron_ingot', 'forge', 'Iron Ingot', { ore: 2, wood: 1 }, { iron_ingot: 2 }, (RECIPE.iron_ingot?.t ?? 2) * 2),
  H('copper_ingot', 'forge', 'Copper Ingot', { copper_ore: 2, wood: 1 }, { copper_ingot: 2 }, (RECIPE.copper_ingot?.t ?? 2) * 2),
  H('charcoal', 'forge', 'Charcoal', { wood: 1 }, { charcoal: 2 }, 4),
  // the Field Bench: hammer and anvil, draw plate, file, saw, taps and a soldering iron
  H('iron_plate', 'bench', 'Iron Plate', { iron_ingot: 3 }, { iron_plate: 2 }, 'iron_plate'),
  H('iron_rod', 'bench', 'Iron Rod', { iron_ingot: 1 }, { iron_rod: 1 }, 'iron_rod'),
  H('gear', 'bench', 'Gear', { iron_ingot: 1 }, { gear: 1 }, 'gear'),
  H('copper_wire', 'bench', 'Copper Wire', { copper_ingot: 1 }, { copper_wire: 2 }, 'copper_wire'),
  H('screw', 'bench', 'Screws', { iron_rod: 1 }, { screw: 4 }, 'screw'),
  H('planks', 'bench', 'Timber Planks', { wood: 1 }, { plank: 4 }, 4, 8),
  // the first catch's bait and bedding before the Feed Mixer (0:55): a felled crown's leaves, pressed or twisted by hand
  H('fodder', 'bench', 'Leaf Fodder', { leaves: 2 }, { fodder: 3 }, 'fodder_leaves', 8),
  H('fibre', 'bench', 'Leaf Fibre', { leaves: 2 }, { fibre: 1 }, 2),
  // the lab's glass before the Foundry's quartz glass (0:45): gravel ground to sand for the Smelter
  H('sand', 'bench', 'Sand (ground gravel)', { gravel: 2 }, { sand: 1 }, 4),
  // the Sequencer's reagent before the Refinery (1:05): charcoal ash steeped through a leaf mash
  H('reagent', 'bench', 'Reagent (leaf lye)', { charcoal: 1, leaves: 3 }, { reagent: 1 }, 'reagent_ash'),
  // V9 2.5 N1: made by hand at the Field Bench in 10 s
  H('neural_tab', 'bench', 'Neural Tab', { copper_wire: 2, iron_plate: 1 }, { neural_tab: 1 }, 0, 10),
].filter((r) => [...Object.keys(r.in), ...Object.keys(r.out)].every((k) => !!ITEMS[k]));
export const HAND_RECIPE: Record<string, HandRecipe> = Object.fromEntries(HAND_RECIPES.map((r) => [r.id, r]));

export interface FabOrder { r: HandRecipe; n: number }
const FAB_KW = 4;

export class Fabricator {
  /** orders waiting, the first one running */
  readonly queue: FabOrder[] = [];
  /** the craft in hand: its recipe and seconds done (its inputs are already out of the stores) */
  cur: { r: HandRecipe; t: number } | null = null;
  /** why the head of the queue is stuck ('' while it runs) */
  stuck = '';
  made = 0;
  private gate: ((id: string) => string | null) | null = null;
  private fxT = 0;
  private pending: Record<string, number> = {};
  constructor(readonly c: Colony) {}
  /** the progression agent's lock: a reason a recipe is not open yet, or null */
  setGate(fn: ((id: string) => string | null) | null) { this.gate = fn; }
  locked(id: string) { return this.gate?.(id) ?? null; }
  /** '' when one of recipe id can be started now, else why not */
  whyNot(id: string): string {
    const r = HAND_RECIPE[id]; if (!r) return 'No such recipe';
    const lk = this.locked(id); if (lk) return lk;
    return this.c.stock.lack(r.in as Record<string, number>);
  }
  /** queue n crafts of a recipe ('' or why not; a short stock still queues, it waits for the inputs) */
  order(id: string, n = 1): string {
    const r = HAND_RECIPE[id]; if (!r) return 'No such recipe';
    const lk = this.locked(id); if (lk) { sfx('deny'); return lk; }
    const last = this.queue[this.queue.length - 1];
    if (last && last.r === r) last.n += n; else this.queue.push({ r, n });
    if (this.queue.length > 8) { this.queue.pop(); sfx('deny'); return 'The fabricator queue holds eight orders'; }
    this.c.g.emit('fab-order', { id, n });
    return '';
  }
  /** drop order i (the running craft's inputs go back into the stores) */
  cancel(i: number) {
    const o = this.queue[i]; if (!o) return;
    if (i === 0 && this.cur) { for (const [k, n] of Object.entries(this.cur.r.in)) this.c.stock.put(k, n, this.c.pod.x, this.c.pod.z); this.cur = null; }
    this.queue.splice(i, 1); this.stuck = '';
  }
  get busy() { return !!this.cur; }
  /** 0..1 of the craft in hand */
  get progress() { return this.cur ? Math.min(1, this.cur.t / this.cur.r.t) : 0; }
  private hatch(out = new THREE.Vector3()) { const p = this.c.pod; return p.toWorld(p.model.door.clone(), out); }

  update(simDt: number) {
    const c = this.c;
    if (simDt <= 0) return;
    // what did not fit in the hold last time
    if (Object.keys(this.pending).length && Math.random() < simDt) { const p = this.pending; this.pending = {}; for (const [k, n] of Object.entries(p)) { const got = c.stock.put(k, n, c.pod.x, c.pod.z); if (got < n) this.pending[k] = n - got; } }
    if (!this.cur) {
      const o = this.queue[0];
      if (!o) { c.vitals.removeFlow('fabricator'); this.stuck = ''; return; }
      const lk = this.locked(o.r.id), why = lk ?? c.stock.lack(o.r.in as Record<string, number>);
      if (why) { this.stuck = why; c.vitals.removeFlow('fabricator'); return; }
      c.stock.pay(o.r.in as Record<string, number>);
      this.cur = { r: o.r, t: 0 }; this.stuck = '';
      sfx('open', 1.3, 0.25);
    }
    if (!c.vitals.powerOk) { this.stuck = 'NO POWER'; c.vitals.removeFlow('fabricator'); return; }
    c.vitals.addFlow('fabricator', { kw: -FAB_KW });
    const cur = this.cur!; cur.t += simDt; this.stuck = '';
    // the work shows at the hatch: forge glow and sparks, bench dust and the odd click
    this.fxT -= simDt;
    if (this.fxT <= 0) {
      this.fxT = 0.18 + Math.random() * 0.2;
      const h = this.hatch();
      if (cur.r.bench === 'forge') { vfx2d.play('spark', h.x, h.y + 0.3, h.z, { scale: 0.2, ramp: 'glowAmber' as never, emit: 3, speed: 1.6, vel: [0, 1.4, 0], grav: 6 }); if (Math.random() < 0.3) sfx('hit', 1.8, 0.1); }
      else { if (Math.random() < 0.5) vfx2d.play('spark', h.x, h.y + 0.3, h.z, { scale: 0.14, ramp: 'glowTeal' as never, emit: 2, speed: 1.2, vel: [0, 1, 0], grav: 6 }); if (Math.random() < 0.35) sfx('click', 1.6, 0.12); }
    }
    if (cur.t < cur.r.t) return;
    // done: the outputs go into the hold
    this.cur = null; this.made++;
    for (const [k, n] of Object.entries(cur.r.out)) { const got = c.stock.put(k, n, c.pod.x, c.pod.z); if (got < n) this.pending[k] = (this.pending[k] ?? 0) + n - got; }
    if (Object.keys(this.pending).length) c.alert('THE HOLD IS FULL: place a crate in the arms\' reach', 'warn', undefined, 'hold-full');
    const h = this.hatch();
    floatText(c.g, h.x, h.y + 1.6, h.z, '+' + Object.entries(cur.r.out).map(([k, n]) => `${n} ${(ITEMS[k]?.name ?? k).toUpperCase()}`).join(' · '), 'good' as never, { life: 2 });
    sfx('done', 1.4, 0.35);
    c.g.emit('hand-crafted', { id: cur.r.id, bench: cur.r.bench, out: cur.r.out });
    const o = this.queue[0]; if (o && o.r === cur.r && --o.n <= 0) this.queue.shift();
    if (!this.queue.length) c.vitals.removeFlow('fabricator');
  }
  toJSON() { return { q: this.queue.map((o) => [o.r.id, o.n] as [string, number]), cur: this.cur ? [this.cur.r.id, this.cur.t] as [string, number] : null, made: this.made }; }
  load(d: unknown) {
    const s = d as Partial<ReturnType<Fabricator['toJSON']>> | null; if (!s || typeof s !== 'object') return;
    this.queue.length = 0;
    for (const [id, n] of s.q ?? []) { const r = HAND_RECIPE[id]; if (r && n > 0) this.queue.push({ r, n }); }
    if (s.cur) { const r = HAND_RECIPE[s.cur[0]]; if (r && this.queue[0]?.r === r) this.cur = { r, t: Number(s.cur[1]) || 0 }; }
    this.made = Number(s.made) || 0;
  }
  dispose() { this.c.vitals.removeFlow('fabricator'); }
}
