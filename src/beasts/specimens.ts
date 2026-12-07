// BIRDS AND BUGS FOR THE GENE LAB (fauna -> the splice, V9 2.3). The region's birds and invertebrates are not beasts,
// but their genes splice (life/invert/splice.ts FAUNA_GENES: wings, plumes, keen eyes, carapace, mandibles, horn,
// pincers, silk, venom, a lantern, an ink sac, chromatophores; several carry a weird-ability gene `ab_<id>`,
// life/abilities/defs.ts). A specimen is caught two ways:
//   GIANTS   a baited Cage Trap takes a solitary giant by the trap's own size rule: a body up to 2 m long (Ironhorn,
//            Mirecrawler) walks in for the bait and the drop door shuts on it; the Siegetail and the Lanternpede are
//            large (the Sedative Dart, PATH capture:large, as for the large beasts).
//   SWARMS AND BIRDS  the pod's drone flies out with its net and a specimen jar (the Splice Rig's FIELD panel: NET A BIRD,
//            JAR A BUG): it closes on one bird of the flock or one bug of the swarm, nets it, and flies it home.
// Either way the specimen goes live to the lab (Invert.capture / Avian.capture take it out of the world): the Sampler
// draws its tissue (3 samples, labelled with its genes) into the stores. The Sequencer reads one GENE of a sample into
// a gene vial (vialsOf: the gene's bestiary donor slot, its ability tag riding on the allele); the Splice Rig loads it
// like any vial.
//   R.fauna.lureGiant(trap)          the trap's step when no beast is lured (true: busy with a giant)
//   R.fauna.targets()                the flocks, swarms and giants seen near the pod (the FIELD panel)
//   R.fauna.net(target)              send a drone (null, or why not)        R.fauna.tasks  the runs in flight
//   faunaVial(sample, slot, gene?)   the vial a fauna sample gives for a slot (or a named gene)
import type { FBuilding } from '../factory/factory';
import type { ItemId } from '../factory/items';
import type { Drone } from '../colony/drones';
import type { Ranch, Sample } from './ranch';
import type { Slot, Vial } from './genome';
import type { Bird, Flock } from '../life/avian/flocks';
import type { Giant, Swarm } from '../life/invert/bugs';
import { FAUNA_GENES, vialsOf, type Specimen } from '../life/invert/splice';
import { abilityOfTag } from '../life/abilities/defs';
import { BUG_MODELS } from '../life/invert/bugs.gen';
import { faunaOf } from '../fauna/system';
import { FODDER, trapDoor } from './furniture';
import { sfx } from '../audio/audio';
import { toast } from '../ui/kit';

/** the Cage Trap holds a body up to this long (m): medium and under */
export const TRAP_MAX_LEN = 2;
const TRAP_REACH = 14, SAMPLES_PER = 3, NET_S = 2.4, NO_DRONE_S = 30, FIELD_R = 140;
export const giantLength = (g: Giant) => (BUG_MODELS[g.sp.id]?.length ?? 1) * g.scale;

/** the fauna part of a tissue sample: whose genes it carries */
export interface FaunaTag { kind: 'bird' | 'bug'; species: string; genes: string[] }
/** a gene's label for the lab: "Venom (jaw) + Venom Spit" */
export function geneLabel(gene: string): string {
  const f = FAUNA_GENES[gene]; if (!f) return gene;
  const ab = abilityOfTag(f.vial.ab);
  return `${f.name}${ab ? ` + ${ab.name}` : ''}`;
}
/** the genes of a fauna sample that give a vial for `slot` */
export const genesFor = (s: Sample, slot: Slot) => (s.fauna?.genes ?? []).filter((g) => FAUNA_GENES[g]?.vial.slot === slot);
/** the vial a fauna sample gives: the named gene, else the first gene that lands on `slot` */
export function faunaVial(s: Sample, slot: Slot, gene?: string): Vial | null {
  if (!s.fauna) return null;
  const g = gene && s.fauna.genes.includes(gene) && FAUNA_GENES[gene]?.vial.slot === slot ? gene : genesFor(s, slot)[0];
  return g ? vialsOf({ genes: [g] })[0] ?? null : null;
}

export type FieldTarget =
  | { kind: 'bird'; species: string; name: string; genes: string[]; n: number; x: number; z: number; dist: number; flock: Flock }
  | { kind: 'swarm'; species: string; name: string; genes: string[]; n: number; x: number; z: number; dist: number; swarm: Swarm }
  | { kind: 'giant'; species: string; name: string; genes: string[]; n: number; x: number; z: number; dist: number; giant: Giant; len: number; trap: boolean };
export interface NetTask {
  kind: 'bird' | 'bug'; species: string; name: string; phase: 'wait' | 'fly' | 'net' | 'home'; t: number; drone: Drone | null;
  flock?: Flock; bird?: Bird; swarm?: Swarm; i?: number; spec?: Specimen;
}

export class FaunaCatch {
  tasks: NetTask[] = [];
  /** giant id -> the trap that lures it */
  private lured = new Map<number, number>();
  /** traps shut on a giant: trap id -> ranch time the drone has carried it off to the lab (the door is raised then) */
  private held = new Map<number, number>();
  /** the trap's door is down on a giant (a few seconds, until the drone has lifted it out) */
  holds(t: FBuilding) { const u = this.held.get(t.id); if (u === undefined) return false; if (this.R.now < u) return true; this.held.delete(t.id); return false; }
  constructor(readonly R: Ranch) {}
  private get F() { return faunaOf(this.R.g); }
  private seen(x: number, z: number) { return this.F?.host.seen?.(x, z) ?? true; }
  /** a giant the trap may hold: its body length against the trap's rule (or the dart on the PATH) */
  trapHolds(g: Giant) { return giantLength(g) <= TRAP_MAX_LEN || this.R.has('capture:large'); }

  // ---------------------------------------------------------------------------------------------- the Cage Trap
  /** a baited trap with no beast coming: a giant of trap size within reach walks in for the bait and is shut in.
   *  True while a giant is on its way (the trap is busy). */
  lureGiant(t: FBuilding): boolean {
    const inv = this.F?.invert; if (!inv) return false;
    let g = inv.giants.find((o) => !o.dead && this.lured.get(o.id) === t.id) ?? null;
    if (!g) {
      let bd = TRAP_REACH;
      for (const o of inv.giants) {
        if (o.dead || this.lured.has(o.id) || !this.trapHolds(o) || o.state === 'threat' || o.state === 'flee' || o.state === 'display') continue;
        const d = Math.hypot(o.x - t.x, o.z - t.z); if (d < bd) { bd = d; g = o; }
      }
      if (!g) return false;
      this.lured.set(g.id, t.id);
      this.R.note(`A ${g.sp.name} comes for the bait in the Cage Trap`);
    }
    // it walks to the bait at its own pace (a threat or a display breaks the lure for now)
    if (g.state === 'threat' || g.state === 'flee' || g.state === 'display') { this.lured.delete(g.id); return false; }
    const d = Math.hypot(g.x - t.x, g.z - t.z);
    if (d > 0.9) { g.state = 'walk'; g.tx = t.x; g.tz = t.z; g.t = 0; g.dur = 60; return true; }
    // the drop door falls: the giant goes live to the lab
    this.lured.delete(g.id);
    this.held.set(t.id, this.R.now + 8); trapDoor(t.id, true);
    const len = giantLength(g);
    const spec = inv.capture(g);
    t.inBuf.set(FODDER() as ItemId, Math.max(0, (t.inBuf.get(FODDER() as ItemId) ?? 0) - 2));
    sfx('crack', 1, 0.8);
    this.R.g.fx.burst(t.x, t.y + 0.4, t.z, 12, 0x8a6a40, { speed: 1.4, up: 1, size: 2.5, life: 0.6, grav: 6 });
    const n = this.toLab(spec, t.x, t.z);
    toast(`The trap shuts on a <b>${spec.name}</b> (${len.toFixed(1)} m). The lab draws ${n} tissue samples: ${spec.genes.map(geneLabel).join(', ')}.`, 'good', 5200);
    return true;
  }

  // ---------------------------------------------------------------------------------------------- into the lab
  /** a live specimen at the Sampler: its tissue samples into the stores, labelled with its genes */
  toLab(spec: Specimen, x?: number, z?: number): number {
    const s: Sample = { sp: spec.species, name: spec.name, from: null, fauna: { kind: spec.kind, species: spec.species, genes: [...spec.genes] } };
    const n = this.R.addSample(s, SAMPLES_PER, x, z);
    this.R.note(`${n} tissue samples from a ${spec.name} (${spec.kind}): ${spec.genes.map((g) => FAUNA_GENES[g]?.name ?? g).join(', ')}`);
    this.R.g.emit('beast-specimen' as never, { kind: spec.kind, species: spec.species, genes: spec.genes, samples: n } as never);
    return n;
  }

  // ---------------------------------------------------------------------------------------------- the field
  /** what the drone's net or the trap could take, seen near the pod (one row per flock, swarm or giant), nearest first */
  targets(): FieldTarget[] {
    const F = this.F, pod = this.R.g.colony?.pod; if (!F || !pod) return [];
    const out: FieldTarget[] = [];
    const near = (x: number, z: number) => Math.hypot(x - pod.x, z - pod.z);
    for (const f of F.avian.flocks) {
      const live = f.birds.filter((b) => !b.dead); if (!live.length) continue;
      const b = live[0], d = near(b.x, b.z); if (d > FIELD_R || !this.seen(b.x, b.z)) continue;
      out.push({ kind: 'bird', species: f.sp.id, name: f.sp.name, genes: f.sp.genes, n: live.length, x: b.x, z: b.z, dist: d, flock: f });
    }
    for (const s of F.invert.swarms) {
      const live = s.bugs.filter((b) => !b.dead).length; if (!live) continue;
      const d = near(s.cx, s.cz); if (d > FIELD_R || !this.seen(s.cx, s.cz)) continue;
      out.push({ kind: 'swarm', species: s.sp.id, name: s.sp.name, genes: s.sp.genes, n: live, x: s.cx, z: s.cz, dist: d, swarm: s });
    }
    for (const g of F.invert.giants) {
      if (g.dead) continue;
      const d = near(g.x, g.z); if (d > FIELD_R || !this.seen(g.x, g.z)) continue;
      out.push({ kind: 'giant', species: g.sp.id, name: g.sp.name, genes: g.sp.genes, n: 1, x: g.x, z: g.z, dist: d, giant: g, len: giantLength(g), trap: this.trapHolds(g) });
    }
    return out.sort((a, b) => a.dist - b.dist);
  }
  /** a run of the drone's net (a bird) or jar (a bug of a swarm) on the target; null, or why not */
  net(t: FieldTarget): string | null {
    if (t.kind === 'giant') return t.trap ? `A ${t.name} is too heavy for the drone: bait a Cage Trap near it` : `A ${t.name} is ${t.len.toFixed(1)} m long: too big for the Cage Trap (Sedative Dart on the PATH)`;
    if (this.tasks.length >= 2) return 'Two drone runs are already out';
    if (!(this.R.g.colony?.drones ?? []).length) return 'Needs a drone (the pod\'s drone bay)';
    const task: NetTask = { kind: t.kind === 'bird' ? 'bird' : 'bug', species: t.species, name: t.name, phase: 'wait', t: 0, drone: null };
    if (t.kind === 'bird') task.flock = t.flock; else task.swarm = t.swarm;
    this.tasks.push(task);
    this.R.note(`A drone goes out to ${t.kind === 'bird' ? 'net' : 'jar'} a ${t.name}`);
    return null;
  }
  /** a free drone of the pod (not on a lead, a hose, a salvage or a mining run) */
  private freeDrone(): Drone | null {
    const busy = new Set<Drone | null>(this.tasks.map((t) => t.drone));
    const lead = (this.R.g as unknown as { lead?: { tasks: { drone: Drone | null }[] } }).lead;
    for (const t of lead?.tasks ?? []) busy.add(t.drone);
    return (this.R.g.colony?.drones ?? []).find((d) => !busy.has(d) && !d.steering && !d.limping && d.battery > 30 && !d.carrying && !d.cargo && !d.load && !d.working && (!d.order || d.order.k === 'return')) ?? null;
  }
  update(dt: number) {
    for (const t of [...this.tasks]) {
      t.t += dt;
      if (this.step(t, dt)) { if (t.drone && !t.drone.steering) { t.drone.working = false; t.drone.order = { k: 'return' }; } this.tasks.splice(this.tasks.indexOf(t), 1); }
    }
  }
  /** where the run's quarry is now (a live bird of the flock, a live bug of the swarm) */
  private quarry(t: NetTask): { x: number; y: number; z: number } | null {
    if (t.kind === 'bird') {
      if (!t.bird || t.bird.dead || !t.flock?.birds.includes(t.bird)) t.bird = t.flock?.birds.find((b) => !b.dead);
      return t.bird ?? null;
    }
    const s = t.swarm; if (!s) return null;
    if (t.i === undefined || !s.bugs[t.i] || s.bugs[t.i].dead) t.i = s.bugs.findIndex((b) => !b.dead);
    return t.i >= 0 ? s.bugs[t.i] : null;
  }
  private step(t: NetTask, dt: number): boolean {
    const F = this.F, pod = this.R.g.colony?.pod; if (!F || !pod) return true;
    if (t.phase === 'wait') {
      t.drone = this.freeDrone();
      if (t.drone) { t.phase = 'fly'; t.t = 0; sfx('click', 1, 0.5); }
      else if (t.t > NO_DRONE_S) { toast(`No drone came free to ${t.kind === 'bird' ? 'net' : 'jar'} the ${t.name}: the run is called off`, 'warn', 3600); return true; }
      return false;
    }
    const d = t.drone!;
    if (t.phase === 'home') {
      // it flies the specimen home; at the pod the lab takes it
      d.order = { k: 'return' };
      if (Math.hypot(d.x - pod.x, d.z - pod.z) < 4 || t.t > 45) {
        const n = t.spec ? this.toLab(t.spec, pod.x, pod.z) : 0;
        if (t.spec) toast(`The drone brings in a <b>${t.spec.name}</b>: ${n} tissue samples (${t.spec.genes.map(geneLabel).join(', ')})`, 'good', 5000);
        sfx('done', 1, 0.6);
        return true;
      }
      return false;
    }
    const q = this.quarry(t);
    if (!q) { toast(`The ${t.name} ${t.kind === 'bird' ? 'flock' : 'swarm'} is gone: the drone comes home`, 'info', 3000); return true; }
    if (t.phase === 'fly') {
      d.order = { k: 'move', x: q.x, z: q.z };
      if (Math.hypot(d.x - q.x, d.z - q.z) < 1.6) { t.phase = 'net'; t.t = 0; sfx('pulse', 1, 0.5); }
      else if (t.t > 90) { toast(`The drone could not close on the ${t.name}`, 'warn', 3000); return true; }
      return false;
    }
    // the net: the drone hangs over the quarry, the net drops and is drawn up; then the jar is sealed
    d.order = { k: 'move', x: q.x, z: q.z }; d.working = true;
    if (Math.random() < dt * 12) this.R.g.fx.spray(d.x, d.y - 0.4, d.z, 0, -1, 0, 2, 0xd8d0b0, { speed: 1.4, cone: 0.6, size: 1.4, life: 0.4, grav: 2 });
    if (t.t < NET_S) return false;
    d.working = false;
    if (t.kind === 'bird' && t.bird) t.spec = F.avian.capture(t.bird);
    else if (t.swarm && t.i !== undefined && t.i >= 0) t.spec = F.invert.capture([t.swarm, t.i]);
    if (!t.spec) return true;
    sfx('click', 1.2, 0.7);
    this.R.g.fx.burst(d.x, d.y - 0.5, d.z, 10, t.kind === 'bird' ? 0xe8dcc0 : 0x9ad070, { speed: 1.2, up: 0.6, size: 2, life: 0.6, grav: 4 });
    t.phase = 'home'; t.t = 0;
    return false;
  }
}
