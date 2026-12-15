// BEASTS (V9 2.3): how each of the ten archetypes is reached from the species the player can get, by capture and the
// Splice Rig. A path: catch two of the base species (the cage trap; a large one after the Sedative Dart), take a tissue
// sample of each donor (a capture, a carcass or the drone's field catch), sequence the table's regions into vials, and
// breed the pair with the vials loaded (the rig's 2 slots), the vials replacing the mother's passed-on alleles. A body
// with more than two extra rumps takes a generation per two (the vial stacks two on the mother's shown rumps). Each
// generation is bred here for real (genome.ts breed, the game's own crossover, splice odds and 4% mutation) and the share
// of the litter that shows the step's goal is counted; the last step's goal is the archetype itself (archetypeOf).
// Pure: no DOM, no GL. tests.ts checks every archetype; ?test=archetypes shows the table.
import { Rand, hashi } from '../core/rand';
import { wildGenome, breed, makeVial, expressed, rumpsOf, armsOf, BODY_SLOTS, BREED, spliceOdds, type Genome, type Slot, type Vial, type SpliceOpts } from './genome';
import { SPECIES_GENES, speciesName, LARGE } from './species';
import { ARCHETYPES, archetypeOf, type Archetype } from './archetypes';
import { tierOfSpecies, openSpecies } from './biomes';

export interface PathStep {
  gen: number;
  /** the pair: the mother (the target of the vials) and the father, by what they are */
  mother: string; father: string;
  vials: Vial[];
  /** the share of births that showed this step's goal (n bred) */
  p: number; n: number;
  /** the goal in words ("TORSO Gapejaw, 1 extra rump") */
  goal: string;
}
export interface SplicePath {
  id: string; name: string;
  /** every species the path needs, the base first */
  species: string[];
  /** the CI tier at which all of them are open (beasts/biomes.ts) */
  ci: number;
  /** the base species is large: the Sedative Dart (PATH capture:large) before the trap holds it */
  dart: boolean;
  /** samples: one per donor species, the slots sequenced from it */
  samples: { sp: string; slots: Slot[] }[];
  steps: PathStep[];
  /** the archetype came out of the last generation (and how many vials the busiest generation loaded) */
  ok: boolean; vialsMax: number;
  /** the implants the table adds after birth */
  implants: string[];
  /** a one-line summary */
  line: string;
}

const goalOf = (a: Archetype, rumps: number) => (g: Genome) => {
  const X = expressed(g);
  if (!BODY_SLOTS.every((s) => X[s].sp === (a.graft[s] ?? a.base))) return false;
  if ((X.organ.v || '') !== (SPECIES_GENES[a.organ ?? a.base]?.organ ?? '')) return false;
  if (rumpsOf(X.extra) !== rumps) return false;
  return armsOf(X.extra) === (a.arms || a.base === 'spiracle' ? 1 : 0);
};
const words = (a: Archetype, rumps: number) => [
  ...Object.entries(a.graft).map(([s, sp]) => `${s.toUpperCase()} ${speciesName(sp as string)}`),
  a.organ ? `ORGAN ${SPECIES_GENES[a.organ]?.organ ?? '?'} (${speciesName(a.organ)})` : '',
  a.arms ? `EXTRA arms (${speciesName(a.arms)})` : '',
  rumps ? `${rumps + 1} butts` : '',
].filter(Boolean).join(', ') || 'a wild body';

/** the archetype's splice path, bred for real (n births per generation) */
export function splicePath(a: Archetype, o: { n?: number; seed?: number; slots?: number; geneLab?: boolean } = {}): SplicePath {
  const n = o.n ?? 2000, r = new Rand(hashi(o.seed ?? 7, a.id.length * 131 + a.name.charCodeAt(1)));
  const slotsMax = o.slots ?? 2;
  // the donors' samples, slot by slot
  const sm = new Map<string, Slot[]>();
  const want = (sp: string, s: Slot) => { const l = sm.get(sp) ?? []; if (!l.includes(s)) l.push(s); sm.set(sp, l); };
  for (const [s, sp] of Object.entries(a.graft) as [Slot, string][]) want(sp, s);
  if (a.organ) want(a.organ, 'organ');
  if (a.arms) want(a.arms, 'extra');
  if (a.rumps) want(a.base, 'extra');
  const species = [a.base, ...[...sm.keys()].filter((sp) => sp !== a.base)];
  const base: Vial[] = [];
  for (const [s, sp] of Object.entries(a.graft) as [Slot, string][]) { const v = makeVial(sp, s); if (v) base.push(v); }
  if (a.organ) { const v = makeVial(a.organ, 'organ'); if (v) base.push(v); }
  if (a.arms) { const v = makeVial(a.arms, 'extra'); if (v) base.push(v); }
  const gens = Math.max(1, Math.ceil((a.rumps ?? 0) / BREED.rumpStep));
  const steps: PathStep[] = [];
  let mother = wildGenome(a.base, hashi(r.int(1, 1e9), 11)), motherName = `wild ${speciesName(a.base)}`;
  let ok = true, vialsMax = 0;
  for (let k = 1; k <= gens; k++) {
    const rumps = a.rumps ? Math.min(a.rumps, k * BREED.rumpStep) : 0;
    const vials = [...base, ...(a.rumps ? [makeVial(a.base, 'extra')!] : [])];
    vialsMax = Math.max(vialsMax, vials.length);
    const father = wildGenome(a.base, hashi(r.int(1, 1e9), 22 + k));
    const opts: SpliceOpts = { vials, target: 'a', geneLab: o.geneLab };
    const goal = goalOf(a, rumps), last = k === gens;
    let hit = 0, first: Genome | null = null;
    for (let i = 0; i < n; i++) {
      const c = breed(mother, father, r, opts);
      const isGoal = goal(c) && (!last || archetypeOf(c)?.id === a.id);
      if (isGoal) { hit++; first ??= c; }
    }
    steps.push({ gen: k, mother: motherName, father: `wild ${speciesName(a.base)}`, vials, p: hit / n, n, goal: words(a, rumps) });
    if (!first) { ok = false; break; }
    mother = first; motherName = `gen ${k} (${words(a, rumps)})`;
  }
  if (vialsMax > slotsMax) ok = false;
  const ci = Math.max(...species.map(tierOfSpecies));
  const samples = [...sm.entries()].map(([sp, slots]) => ({ sp, slots }));
  const dart = LARGE.includes(a.base);
  const lastP = steps[steps.length - 1]?.p ?? 0;
  const line = `${a.name.toUpperCase()} · CI ${ci}: catch 2 ${speciesName(a.base)}${dart ? ' (dart)' : ''}; `
    + `${samples.map((s) => `${speciesName(s.sp)} ${s.slots.map((x) => x.toUpperCase()).join('+')}`).join(', ')} vial${base.length + (a.rumps ? 1 : 0) > 1 ? 's' : ''}; `
    + `${gens} generation${gens > 1 ? 's' : ''}, ${Math.round(lastP * 100)}% of the last litter${a.implants.length ? `; then ${a.implants.join(' + ')}` : ''}`;
  return { id: a.id, name: a.name, species, ci, dart, samples, steps, ok, vialsMax, implants: a.implants, line };
}
/** every archetype's path */
export const allPaths = (o: { n?: number; seed?: number } = {}) => ARCHETYPES.map((a) => splicePath(a, o));
/** the archetypes a player can reach at a CI tier (every species of the path open) */
export const reachableAt = (ciTier: number) => { const open = new Set(openSpecies(ciTier)); return ARCHETYPES.filter((a) => splicePath(a, { n: 200 }).species.every((sp) => open.has(sp))).map((a) => a.id); };
/** the per-vial odds the paths are bred at (the rig outside a Gene Lab) */
export const PATH_ODDS = spliceOdds({});
void BREED;
