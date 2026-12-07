// BEASTS: the individual. A record per beast (id, lineage, genome, implants, needs, stress, age, jobs, health), the
// capture (stress 60, tame after 2 minutes fed and rested), breeding (two tame adults; the litter's genomes are
// drawn at conception, the splice applied then; born after gestation; both parents rest 4:00), the job checkboxes
// (the best job the tier allows is auto-assigned; any job scoring 1+ may be ticked, as many as the tier runs), and
// one tick() that runs needs, stress, age and health together and returns what happened. Pure: the game supplies
// the room score, the bed, the work and the food, and acts on the events.
import { Rand, hashi } from '../core/rand';
import { breed, wildGenome, type Genome, type SpliceOpts, type BirthLog } from './genome';
import { bodyOf, designOf, lineageKey, lineageName, type Body } from './pheno';
import { jobScores, bestJob, allowedJobs, jobSlots, JOB, type JobId, type JobScores } from './jobs';
import { freshNeeds, tickNeeds, feed, expectation, reds, redCount, NEEDS, type Needs, type NeedsEnv } from './needs';
import { freshStress, tickStress, stressWork, isOverjoyed, STRESS, type Stress, type StressEvent } from './stress';
import { AGE, lifespanOf, stageOf, grownOf, ageWork, appetite, ageHazard, type DeathCause, type Stage } from './age';
import { tierOf, fitOf, neuralLoad, capacityOf, installImplant as installImp, uninstallImplant as uninstallImp, INHIBITOR, type Implant } from './implants';
import type { Design } from '../life/design';
import './archetypes';

export interface Beast {
  id: number; name: string;
  /** lineage key and name (beasts/lineage.ts book) */
  lineage: string; lineageName: string;
  mother: number | null; father: number | null; gen: number;
  genome: Genome;
  implants: Implant[];
  needs: Needs; stress: Stress;
  /** seconds lived; lifespan (s) */
  age: number; lifespan: number;
  health: number;
  tamed: boolean;
  /** seconds fed and rested since the catch (tame at 120) */
  tameT: number;
  jobs: JobId[]; autoJob: boolean;
  /** breeding: may not breed again before; the litter it carries */
  cooldownUntil: number; pregnancy: Pregnancy | null;
  dead: { cause: DeathCause; at: number } | null;
  /** cached body and scores (rebuilt from the genome and implants: not saved) */
  _body?: Body; _scores?: JobScores; _key?: string;
}
export interface Pregnancy { mother: number; father: number; conceived: number; due: number; litter: Genome[]; logs: BirthLog[] }

export const TAME_AFTER = 120;

const SYL = ['ba', 'bo', 'bru', 'da', 'dun', 'fen', 'go', 'gru', 'ka', 'ko', 'lo', 'lum', 'ma', 'mo', 'nub', 'pa', 'pim', 'ro', 'ru', 'sa', 'tam', 'to', 'tu', 'wo', 'zu'];
/** a short pet name from the seed: "Brumo", "Kotu" */
export function petName(seed: number): string {
  const r = new Rand(hashi(seed, 0xbea5)), n = r.chance(0.3) ? 3 : 2;
  let s = ''; for (let i = 0; i < n; i++) s += r.pick(SYL);
  return s[0].toUpperCase() + s.slice(1);
}

export function makeBeast(id: number, genome: Genome, o: { age?: number; tamed?: boolean; stress?: number; mother?: number | null; father?: number | null; gen?: number } = {}): Beast {
  const b: Beast = {
    id, name: petName(genome.seed), lineage: lineageKey(genome), lineageName: lineageName(genome),
    mother: o.mother ?? null, father: o.father ?? null, gen: o.gen ?? 0, genome,
    implants: [], needs: freshNeeds(), stress: freshStress(o.stress ?? 0),
    age: o.age ?? 0, lifespan: lifespanOf(genome.seed), health: 100,
    tamed: o.tamed ?? false, tameT: 0, jobs: [], autoJob: true, cooldownUntil: 0, pregnancy: null, dead: null,
  };
  assignJobs(b);
  return b;
}
/** a wild adult of a species, caught: stress 60, untamed */
export function catchWild(id: number, sp: string, seed: number): Beast {
  const g = wildGenome(sp, seed), r = new Rand(hashi(seed, 0xa6e));
  return makeBeast(id, g, { age: AGE.grow + r.range(10, 50) * 60, tamed: false, stress: STRESS.catch });
}

// ------------------------------------------------------------------------------------------------ derived
export function body(b: Beast): Body { if (!b._body) b._body = bodyOf(b.genome); return b._body; }
export const tier = (b: Beast) => tierOf(b.implants);
export const stage = (b: Beast): Stage => stageOf(b.age, b.lifespan);
export const design = (b: Beast): Design => designOf(b.genome, { fit: fitOf(b.implants), grown: grownOf(b.age) });
export function scores(b: Beast): JobScores {
  const k = b.implants.map((i) => i.id).sort().join(',');
  if (!b._scores || b._key !== k) { b._scores = jobScores(body(b), designOf(b.genome, { fit: fitOf(b.implants) })); b._key = k; }
  return b._scores;
}
export const fodder = (b: Beast) => body(b).fodder * appetite(stage(b));
export const expect = (b: Beast) => expectation(tier(b), body(b).comfort);
export const capacity = (b: Beast) => capacityOf(tier(b));
/** the job's work multiplier now: age, the meter, overjoyed */
export function workMul(b: Beast, now: number): number {
  if (b.dead || !b.tamed) return 0;
  const j = b.jobs[0], joy = j && isOverjoyed(b.stress, now) ? JOB[j].joy.mul : 1;
  return ageWork(stage(b)) * stressWork(b.stress) * joy;
}

// ------------------------------------------------------------------------------------------------ jobs and implants
/** re-pick the auto job (on taming, an implant, growing up); keeps ticked jobs the tier still allows */
export function assignJobs(b: Beast): void {
  if (!b.tamed || stage(b) === 'juvenile') { b.jobs = []; return; }
  const t = tier(b), sc = scores(b), ok = allowedJobs(sc, t);
  b.jobs = b.jobs.filter((j) => ok.includes(j)).slice(0, jobSlots(t));
  if (b.autoJob) { const best = bestJob(sc, t); if (best && !b.jobs.includes(best)) b.jobs = [best, ...b.jobs].slice(0, jobSlots(t)); }
  b.needs.load = neuralLoad(b.jobs.length, b.implants);
}
/** tick a job's checkbox; false if the score or the tier does not allow it */
export function setJob(b: Beast, j: JobId, on: boolean): boolean {
  const t = tier(b);
  if (on) {
    if (!allowedJobs(scores(b), t).includes(j) || !b.tamed) return false;
    if (!b.jobs.includes(j)) { b.jobs.push(j); if (b.jobs.length > jobSlots(t)) b.jobs.shift(); }
  } else b.jobs = b.jobs.filter((x) => x !== j);
  b.autoJob = false;
  b.needs.load = neuralLoad(b.jobs.length, b.implants);
  return true;
}
export function install(b: Beast, id: string) { const r = installImp(b.implants, id); if (r.ok) { b._scores = undefined; assignJobs(b); } return r; }
export function uninstall(b: Beast, id: string) { const r = uninstallImp(b.implants, id); if (r) { b._scores = undefined; assignJobs(b); } return r; }

// ------------------------------------------------------------------------------------------------ breeding
export function canBreed(a: Beast, m: Beast, now: number): string | null {
  for (const x of [a, m]) {
    if (x.dead) return `${x.name} is dead`;
    if (!x.tamed) return `${x.name} is not tame`;
    if (stage(x) === 'juvenile') return `${x.name} is not grown`;
    if (now < x.cooldownUntil) return `${x.name} is resting (${Math.ceil(x.cooldownUntil - now)} s)`;
    if (x.pregnancy) return `${x.name} is carrying a litter`;
  }
  if (a.id === m.id) return 'needs two beasts';
  return null;
}
/** conceive: the litter's genomes are drawn now (splice vials applied, target parent A = the mother) */
export function conceive(mother: Beast, father: Beast, now: number, r: Rand, o: SpliceOpts = {}): Pregnancy {
  const n = body(mother).small ? 2 : 1, litter: Genome[] = [], logs: BirthLog[] = [];
  for (let i = 0; i < n; i++) { const log: BirthLog = { spliced: [], failed: [], mutated: [] }; litter.push(breed(mother.genome, father.genome, r, o, log)); logs.push(log); }
  const p: Pregnancy = { mother: mother.id, father: father.id, conceived: now, due: now + AGE.gestation, litter, logs };
  mother.pregnancy = p; mother.cooldownUntil = p.due + AGE.cooldown; father.cooldownUntil = now + AGE.cooldown;
  return p;
}
/** give birth (at or after the due time): newborns, tame (born in the pen), stress 0 */
export function deliver(mother: Beast, father: Beast | null, now: number, nextId: () => number): Beast[] {
  const p = mother.pregnancy; if (!p || now < p.due) return [];
  mother.pregnancy = null;
  const gen = Math.max(mother.gen, father?.gen ?? 0) + 1;
  return p.litter.map((g) => makeBeast(nextId(), g, { tamed: true, mother: p.mother, father: p.father, gen }));
}

// ------------------------------------------------------------------------------------------------ the tick
export interface BeastEnv extends NeedsEnv {
  /** fodder units put in front of it this tick (it eats what it wants; the rest is returned) */
  food?: number;
  /** a failure-free start: it cannot starve (V9: no failure before 0:30) */
  noStarve?: boolean;
}
export type BeastEvent = StressEvent | { k: 'tamed' } | { k: 'grown' } | { k: 'elder' } | { k: 'due' } | { k: 'died'; cause: DeathCause };
export interface TickOut { events: BeastEvent[]; ate: number }

export function tick(b: Beast, env: BeastEnv, now: number, dt: number, r: Rand): TickOut {
  const ev: BeastEvent[] = [];
  if (b.dead || b.stress.phase === 'escaped') return { events: ev, ate: 0 };
  const st0 = stage(b);
  b.age += dt;
  const st1 = stage(b);
  if (st0 !== st1) { ev.push({ k: st1 === 'elder' ? 'elder' : 'grown' }); assignJobs(b); }
  const ate = env.food ? feed(b.needs, env.food, fodder(b)) : 0;
  tickNeeds(b.needs, { ...env, working: env.working && b.jobs.length > 0 && workMul(b, now) > 0 }, dt);
  if (env.noStarve) b.needs.food = Math.max(b.needs.food, NEEDS.red);
  b.needs.load = neuralLoad(b.jobs.length, b.implants);
  // taming: fed and rested for two minutes
  if (!b.tamed && b.needs.food >= NEEDS.red && b.needs.rest >= NEEDS.red) {
    b.tameT += dt;
    if (b.tameT >= TAME_AFTER) { b.tamed = true; ev.push({ k: 'tamed' }); assignJobs(b); }
  }
  const ex = expect(b), red = reds(b.needs, ex, capacity(b)), n = redCount(red);
  const sev = tickStress(b.stress, {
    reds: n, comfortAbove: b.needs.comfort > ex, joyful: b.needs.comfort >= ex + STRESS.joyMargin,
    temper: body(b).temper, inhibitor: b.implants.some((i) => i.id === INHIBITOR),
    escapes: !b.tamed || (tier(b) === 0 && b.jobs.length === 0), joyDur: b.jobs[0] ? JOB[b.jobs[0]].joy.dur : 120,
  }, now, dt, r);
  ev.push(...sev);
  // health: starving costs, fed and rested heals; age only past the lifespan
  if (b.needs.food <= 0) b.health -= (AGE.starve * dt) / 60;
  else if (!red.food && !red.rest) b.health = Math.min(100, b.health + (AGE.heal * dt) / 60);
  if (b.health <= 0) die(b, 'starvation', now, ev);
  else if (r.next() < ageHazard(b.age, b.lifespan, dt)) die(b, 'age', now, ev);
  if (b.pregnancy && now + dt >= b.pregnancy.due && now < b.pregnancy.due) ev.push({ k: 'due' });
  return { events: ev, ate };
}
/** an injury (a fight, a fall, a berserk charge); kills at 0 health */
export function hurt(b: Beast, dmg: number, cause: DeathCause, now: number): BeastEvent[] {
  const ev: BeastEvent[] = [];
  if (b.dead) return ev;
  b.health -= dmg;
  if (b.health <= 0) die(b, cause, now, ev);
  return ev;
}
function die(b: Beast, cause: DeathCause, now: number, ev: BeastEvent[]) { b.health = 0; b.dead = { cause, at: now }; b.jobs = []; ev.push({ k: 'died', cause }); }
/** put down (a rogue that could not be calmed) */
export const putDown = (b: Beast, now: number) => { const ev: BeastEvent[] = []; if (!b.dead) die(b, 'rogue', now, ev); return ev; };

/** a fresh child genome from two beasts without the pen (tools, forecasts' samples) */
export const childGenome = (a: Beast, m: Beast, r: Rand, o?: SpliceOpts) => breed(a.genome, m.genome, r, o);
