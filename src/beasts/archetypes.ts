// BEASTS (V9 2.3 table): the ten archetypes as genomes. Each is a base species with the table's spliced regions (the
// spliced allele dominant over the base's own, which stays hidden underneath), its implants, and what the table says
// it is: job, fodder per minute, comfort expectation and neural tier, its rogue episode and its overjoyed bonus. The
// genome alone must derive the job (beasts/jobs.ts); the implants only add to it. A bred body that shows exactly an
// archetype's regions takes its name.
import { hashi } from '../core/rand';
import { wildGenome, BODY_SLOTS, expressed, rumpsOf, armsOf, type Genome, type Slot, type Allele } from './genome';
import { NAMED } from './pheno';
import { SPECIES_GENES } from './species';
import type { JobId } from './jobs';

const wildOrgan = (sp: string) => SPECIES_GENES[sp]?.organ ?? '';

export interface Archetype {
  id: string; name: string; base: string;
  /** spliced body regions: slot -> donor species */
  graft: Partial<Record<Slot, string>>;
  /** spliced organ (its donor), extra arms (donor), extra rumps (count; spliced from the base) */
  organ?: string; arms?: string; rumps?: number;
  implants: string[];
  /** the table */
  job: JobId; fodder: number; diet: 'fodder' | 'meat'; comfort: number; tier: number;
  rogue: string; joy: string;
}
const A = (a: Archetype) => a;
export const ARCHETYPES: Archetype[] = [
  A({ id: 'dungbull', name: 'Dungbull', base: 'mossback', graft: { torso: 'gapejaw' }, rumps: 2, implants: [], job: 'fertilizer', fodder: 3, diet: 'fodder', comfort: 10, tier: 0, rogue: 'fouls its room: machines -50% until cleaned', joy: '3x dung for 2 min' }),
  A({ id: 'fourhand', name: 'Fourhand', base: 'knuckler', graft: {}, arms: 'spiracle', implants: ['cortex_chip', 'cy_gripper', 'cy_gripper'], job: 'assembler', fodder: 2, diet: 'fodder', comfort: 35, tier: 2, rogue: 'Wrecker: unbolts a machine (parts drop)', joy: '2x speed for 90 s' }),
  A({ id: 'longstride', name: 'Longstride', base: 'stiltwool', graft: { back: 'lancehorn' }, implants: ['neural_tab', 'cy_cargo'], job: 'hauler', fodder: 1.5, diet: 'fodder', comfort: 15, tier: 1, rogue: 'stampede: drops its load, knocks stacks over', joy: '+50% speed' }),
  A({ id: 'burrowsnout', name: 'Burrowsnout', base: 'scaleback', graft: { head: 'lancehorn' }, implants: ['neural_tab', 'cy_digclaw'], job: 'miner', fodder: 2, diet: 'fodder', comfort: 15, tier: 1, rogue: 'digs under a wall (-40% HP)', joy: '+1 crystal' }),
  A({ id: 'puffram', name: 'Puffram', base: 'woolpuff', graft: {}, organ: 'stiltwool', implants: [], job: 'wool', fodder: 1, diet: 'fodder', comfort: 10, tier: 0, rogue: 'panic squeal: -15 mood within 15 m', joy: 'double coat' }),
  A({ id: 'loomback', name: 'Loomback', base: 'spiracle', graft: {}, organ: 'ribbon', implants: ['neural_tab'], job: 'silk', fodder: 1.5, diet: 'fodder', comfort: 20, tier: 1, rogue: 'webs a door shut', joy: '5x silk' }),
  A({ id: 'tankfrog', name: 'Tankfrog', base: 'gapejaw', graft: {}, organ: 'fanfin', implants: [], job: 'oil', fodder: 2, diet: 'fodder', comfort: 15, tier: 0, rogue: 'bursts a pen wall, wanders', joy: '3x oil' }),
  A({ id: 'gravelmaw', name: 'Gravelmaw', base: 'gapejaw', graft: { jaw: 'knuckler' }, implants: ['neural_tab'], job: 'crusher', fodder: 1, diet: 'fodder', comfort: 20, tier: 1, rogue: 'eats crate plates (they come out as pellets)', joy: 'copper pellets too' }),
  A({ id: 'bulwark', name: 'Bulwark', base: 'lancehorn', graft: { back: 'mossback' }, implants: ['cortex_chip', 'cy_plating'], job: 'guard', fodder: 2.5, diet: 'fodder', comfort: 30, tier: 2, rogue: 'berserk: charges a beast or the robot for 45 s', joy: 'guards +25% damage' }),
  A({ id: 'snapjack', name: 'Snapjack', base: 'gallowneck', graft: { head: 'duskwing', jaw: 'shellhunter' }, implants: ['cortex_chip'], job: 'scout', fodder: 2, diet: 'meat', comfort: 30, tier: 2, rogue: 'hunts the herd: attacks a penned grazer', joy: 'brings in a capturable beast' }),
];
export const ARCHETYPE: Record<string, Archetype> = Object.fromEntries(ARCHETYPES.map((a) => [a.id, a]));

/** an archetype's genome: a wild base with the table's regions spliced in (dominant, the base allele hidden under it) */
export function archetypeGenome(a: Archetype, seed = 1): Genome {
  const g = wildGenome(a.base, hashi(seed, a.id.length * 977 + a.name.charCodeAt(0)));
  const put = (s: Slot, al: Allele) => { g.slots[s] = [al, g.slots[s][1]]; };
  for (const [s, sp] of Object.entries(a.graft) as [Slot, string][]) put(s, { sp, dom: 1, sp1: true });
  if (a.organ) put('organ', { sp: a.organ, v: wildOrgan(a.organ), dom: 1, sp1: true });
  if (a.arms) put('extra', { sp: a.arms, v: 'arms', n: 1, dom: 1, sp1: true });
  if (a.rumps) put('extra', { sp: a.base, v: 'rump', n: a.rumps, dom: 1, sp1: true });
  return g;
}
/** the archetype a genome shows exactly (its base everywhere but the table's regions), if any */
export function archetypeOf(g: Genome): Archetype | null {
  const X = expressed(g);
  for (const a of ARCHETYPES) {
    if (!BODY_SLOTS.every((s) => X[s].sp === (a.graft[s] ?? a.base))) continue;
    if ((X.organ.v || '') !== wildOrgan(a.organ ?? a.base)) continue;
    if (rumpsOf(X.extra) !== (a.rumps ?? 0)) continue;
    if (armsOf(X.extra) !== (a.arms || a.base === 'spiracle' ? 1 : 0)) continue;
    return a;
  }
  return null;
}
NAMED.push({ match: (g) => archetypeOf(g)?.name ?? null });
