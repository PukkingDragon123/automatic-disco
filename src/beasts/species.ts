// BEASTS (V9 2.3): what each bestiary species gives to each of the 11 genome slots. A species' allele for a slot grows
// that body region as the species has it (beasts/compose.ts takes the region from the species' own sculpt recipe),
// carries its genes (so the rig and the sculptor see them), its body tags (the job model reads them, beasts/jobs.ts),
// and a dominance the wild alleles scatter around. Pure data.
import { BEASTS } from '../life/bestiary';
import type { Tag, Slot, OrganKind } from './genome';

export interface SpeciesGenes {
  id: string;
  /** fodder per minute an adult of this build eats (meat for the hunters' jaws, see `diet`) */
  fodder: number;
  /** what its jaw eats: fodder, or meat (the hunters) */
  diet: 'fodder' | 'meat';
  /** a small body: litters of 2 */
  small?: boolean;
  /** temperament carried by its head allele: Docile +15 / Volatile -15 to the rogue thresholds (V9 2.4) */
  temper?: 'docile' | 'volatile';
  /** comfort trait carried by its alleles (added to the expectation, V9 2.4), by slot */
  comfort?: Partial<Record<Slot, number>>;
  /** its organ allele (silk, oil, gizzard, fleece) and its native extra (a six-limbed species' middle pair) */
  organ?: OrganKind;
  extra?: 'arms';
  /** body tags by slot (jobs.ts scores them) */
  tags: Partial<Record<Slot, Tag[]>>;
  /** wild dominance centre by slot (0..1, default 0.5); a wild allele scatters +-0.25 round it */
  dom?: Partial<Record<Slot, number>>;
}

const S = (s: SpeciesGenes) => s;
/** the species the bio loop uses (every bestiary vertebrate with a sculpt recipe; the titans are not catchable) */
export const SPECIES_GENES: Record<string, SpeciesGenes> = {
  mossback: S({ id: 'mossback', fodder: 2, diet: 'fodder', temper: 'docile',
    tags: { jaw: ['beak', 'grinder'], forelimbs: ['pillar'], hindlimbs: ['pillar'], back: ['shell'], cover: ['shaggy'] }, dom: { back: 0.6 } }),
  stiltwool: S({ id: 'stiltwool', fodder: 1.5, diet: 'fodder', temper: 'docile', organ: 'fleece', comfort: { head: -10 },
    tags: { head: ['ears'], jaw: ['grinder'], forelimbs: ['longLegs'], hindlimbs: ['longLegs'], cover: ['wool'] } }),
  lancehorn: S({ id: 'lancehorn', fodder: 2.5, diet: 'fodder', temper: 'volatile', comfort: { head: -10 },
    tags: { head: ['horn'], jaw: ['grinder'], forelimbs: ['claws'], back: ['broadBack'], cover: ['shaggy'] }, dom: { head: 0.6 } }),
  scaleback: S({ id: 'scaleback', fodder: 2, diet: 'fodder', small: true,
    tags: { jaw: ['grinder'], forelimbs: ['claws'], back: ['plates'], tail: ['balance'] } }),
  gallowneck: S({ id: 'gallowneck', fodder: 2, diet: 'meat', temper: 'volatile',
    tags: { head: ['keenEyes', 'ears'], jaw: ['fangs'], forelimbs: ['runner'], hindlimbs: ['runner'] } }),
  shellhunter: S({ id: 'shellhunter', fodder: 2.5, diet: 'meat', temper: 'volatile',
    tags: { head: ['keenEyes'], jaw: ['fangs', 'crushJaw'], back: ['plates'], tail: ['tailFan'] } }),
  fanfin: S({ id: 'fanfin', fodder: 1.5, diet: 'fodder', organ: 'oil',
    tags: { jaw: ['grinder'], forelimbs: ['longLegs'], hindlimbs: ['longLegs'], back: ['sail'], tail: ['tailFan'] } }),
  gillnewt: S({ id: 'gillnewt', fodder: 1.5, diet: 'meat', small: true,
    tags: { jaw: ['tongue', 'fangs'], cover: ['slime'] } }),
  woolpuff: S({ id: 'woolpuff', fodder: 1, diet: 'fodder', small: true, temper: 'docile',
    tags: { head: ['ears'], jaw: ['grinder'], cover: ['wool'] } }),
  spiracle: S({ id: 'spiracle', fodder: 1.5, diet: 'fodder', temper: 'docile', extra: 'arms', comfort: { head: -5 },
    tags: { jaw: ['grinder'], back: ['plates'] } }),
  ribbon: S({ id: 'ribbon', fodder: 1, diet: 'meat', small: true, organ: 'silk',
    tags: { jaw: ['tongue', 'fangs'], tail: ['balance'], cover: ['scales'] } }),
  reedneck: S({ id: 'reedneck', fodder: 1.5, diet: 'meat',
    tags: { jaw: ['tongue', 'fangs'] } }),
  knuckler: S({ id: 'knuckler', fodder: 2, diet: 'fodder', temper: 'volatile', comfort: { jaw: -5 },
    tags: { head: ['keenEyes', 'ears'], jaw: ['crushJaw', 'fangs'], forelimbs: ['hands'], cover: ['shaggy'] }, dom: { forelimbs: 0.6 } }),
  duskwing: S({ id: 'duskwing', fodder: 1, diet: 'fodder', small: true, comfort: { head: -10 },
    tags: { head: ['bigEars', 'ears'], jaw: ['fangs'], forelimbs: ['wings'] } }),
  gapejaw: S({ id: 'gapejaw', fodder: 2, diet: 'fodder', small: true, organ: 'gizzard',
    tags: { jaw: ['tongue'], torso: ['gut'], forelimbs: ['leap'], hindlimbs: ['leap'], cover: ['slime'] } }),
};
export const SPECIES_IDS = Object.keys(SPECIES_GENES);
/** what the trap holds: medium bodies and under (V9 2.3: a sedative dart for the large ones, PATH capture:large) */
export const LARGE = ['knuckler', 'lancehorn', 'shellhunter', 'gallowneck'];
/** the first region's catchable species (V9 2.3) */
export const FIRST_REGION = ['stiltwool', 'woolpuff', 'mossback', 'scaleback', 'gapejaw'];
export const speciesName = (id: string) => BEASTS[id]?.name ?? id;
/** an organ's own comfort trait (oil glands want a warm, clean room) */
export const ORGAN_COMFORT: Partial<Record<OrganKind, number>> = { oil: 5 };

/** which genome slot a bestiary gene belongs to (the design's genes are rebuilt from the expressed slots) */
export function slotOfGene(id: string): Slot | 'plan' | null {
  if (id === 'vert_quadruped' || id === 'vert_hexapod') return 'plan';
  if (/^eye_|^ears|^whiskers$|^electro$|^frill$|^gills$/.test(id)) return 'head';
  if (/^(molars|carnassials|beak|tongue|omni_teeth|tusks)$/.test(id)) return 'jaw';
  if (/^leg_/.test(id)) return 'forelimbs';
  if (id === 'wing_patagium') return 'forelimbs';
  if (/^(osteoderms|quills|crest|sail|shell_scute)$/.test(id)) return 'back';
  if (/^(shaggy|fur|amphib_skin|cryptic)$/.test(id)) return 'cover';
  if (/^tail_/.test(id)) return 'tail';
  if (/^(endotherm|ectotherm|fat_stores|live_birth|nest_care|spawn|hump|ferment_gut)$/.test(id)) return 'torso';
  return null;
}
