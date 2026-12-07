// BEASTS (V9 2.3): the biome spawn tables. The landing region holds the first region's five catchable species
// (Stiltwool, Woolpuff, Mossback, Scaleback, Gapejaw); every other bio-loop species lives in a neighbouring biome whose
// herds wander into reach when the Colony Index reaches that biome's tier (beasts/system.ts spawns them on 'ci-tier',
// and again on a loaded run). Until then nothing of theirs walks the region: the role fauna round the landing are the
// procedural kinds (game/world.ts spawnFauna keeps bio-loop species out of it), so the first region shows only its five.
// Pure data and lookups.
import { FIRST_REGION, SPECIES_GENES } from './species';

export interface BiomeTable {
  key: string;
  /** what the player reads ("a Lancehorn herd comes down from the Ridge Steppe") */
  name: string;
  /** the Colony Index tier that opens it (0: the landing region) */
  ci: number;
  species: string[];
  /** where its herds come from, for the arrival line */
  from: string;
}
export const BIOME_TABLE: BiomeTable[] = [
  { key: 'meadow', name: 'Meadowland', ci: 0, species: FIRST_REGION, from: 'the meadow' },
  // CI 1 (0:35): the big grazer of the ridge (Longstride, Burrowsnout and Bulwark take its back, horn and body)
  { key: 'ridge', name: 'Ridge Steppe', ci: 1, species: ['lancehorn'], from: 'down from the Ridge Steppe' },
  // CI 2 (0:45): the marsh (the Fanfin's oil gland makes the Tankfrog; the Ribbon's silk gland waits for a strider)
  { key: 'marsh', name: 'Reed Marsh', ci: 2, species: ['fanfin', 'ribbon', 'gillnewt', 'reedneck'], from: 'up out of the Reed Marsh' },
  // CI 3 (1:05): the deep wood (the Fourhand, the Loomback and the Gravelmaw)
  { key: 'wood', name: 'Deepwood', ci: 3, species: ['spiracle', 'knuckler'], from: 'out of the Deepwood' },
  // CI 4 (1:35): the bone ridge's hunters (the Snapjack; the predators on the ridge of 1:50)
  { key: 'bone', name: 'Bone Ridge', ci: 4, species: ['gallowneck', 'shellhunter', 'duskwing'], from: 'over the Bone Ridge' },
];
/** the biome a species lives in */
export const biomeOf = (sp: string): BiomeTable | null => BIOME_TABLE.find((b) => b.species.includes(sp)) ?? null;
/** the CI tier a species opens at (99: none, a titan or not a bio-loop species) */
export const tierOfSpecies = (sp: string) => biomeOf(sp)?.ci ?? 99;
/** the species open at a CI tier */
export const openSpecies = (ciTier: number): string[] => BIOME_TABLE.filter((b) => b.ci <= ciTier).flatMap((b) => b.species);
/** a bio-loop species (one the trap, the sampler and the rig know) */
export const isBioSpecies = (sp: string | undefined | null) => !!sp && !!SPECIES_GENES[sp];
