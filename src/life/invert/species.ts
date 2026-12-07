// INVERTEBRATES (fauna): the lives of the eight species built by tools/blender/creatures/bug_make.py (models in
// bugs.gen.ts). Swarms (fireflies over the meadow at night, swallowtails at the flowers, darters over the water,
// weaver ants on their trails) and solitary giants (a rhinoceros beetle, a scolopendrid centipede, a scorpion, a land
// octopus). Each has its real animals behind it, the biomes it lives in, its place in the food web, when it is about,
// how it answers a threat, its courtship display (moves from life/courtship/defs.ts) and what a splice can take from
// it (genes: carapace, mandibles, silk, venom, ...; splice.ts turns them into the gene lab's vials).
//
//   BUGS[id], BIOME_BUGS[biome], bugsFor(biome)
// Pure data.
import type { BiomeKey } from '../../world/region';
import type { Display } from '../courtship/defs';

/** lantern: drifting and flashing at night; flutter: flower to flower; darter: patrols and hovers over water;
 *  trail: walks a scent trail between the nest and food; giant: a solitary walker */
export type BugHabit = 'lantern' | 'flutter' | 'darter' | 'trail' | 'giant';
export type BugRole = 'pollinator' | 'predator' | 'scavenger' | 'grazer';
export interface BugSpecies {
  id: string; name: string;
  bio: string;
  kind: 'swarm' | 'giant';
  habit: BugHabit;
  biomes: BiomeKey[];
  role: BugRole;
  /** what it eats and what eats it (the food web, for the bestiary) */
  web: string;
  /** swarm size, or giants per region (min, max) */
  count: [number, number];
  active: 'day' | 'night' | 'dusk' | 'any';
  /** walking or cruising speed (m/s) */
  speed: number;
  /** how near a threat comes before it answers (m) */
  shy: number;
  /** a giant's answer to a threat: what it does (the runtime plays it), the sound */
  defend?: { act: 'hiss' | 'sting' | 'rear' | 'ink'; snd: string; flee: boolean };
  /** the sound it makes about its business (a recorded insect sound) */
  call?: { snd: string; k: number; every: number };
  display: Display;
  /** what a splice takes from it (splice.ts FAUNA_GENES) */
  genes: string[];
  /** safe in the first region (harmless: it never answers with venom) */
  gentle: boolean;
}

const S = (b: BugSpecies) => b;
export const BUGS: Record<string, BugSpecies> = {
  glimmerfly: S({ id: 'glimmerfly', name: 'Glimmerfly', kind: 'swarm', habit: 'lantern', role: 'pollinator', gentle: true,
    bio: 'Fireflies (Photinus, and the synchronous Pteroptyx of mangrove rivers): soft-bodied beetles whose last abdominal segments are a cold lantern.',
    web: 'Adults sip nectar; the larvae hunt snails and slugs. Bats, frogs and spiders eat them, though most find them bitter.',
    biomes: ['meadow', 'marsh', 'jungle', 'savanna', 'coast'], count: [22, 34], active: 'night', speed: 0.9, shy: 2,
    call: { snd: 'bug-wing', k: 1.6, every: 9 },
    display: { name: 'Flash Dialogue', choosy: 0.35, bio: 'Photinus: the male flies and flashes his species\' code; a female in the grass answers after her own delay, and the whole swarm drifts into one rhythm.',
      moves: [{ k: 'flash', dur: 3, col: 0xeecc8e, hz: 1.2, glow: true }, { k: 'dance', style: 'wave', dur: 2 }, { k: 'flash', dur: 2, col: 0xeecc8e, hz: 2, glow: true }] },
    genes: ['glow', 'wings'] }),
  sailwing: S({ id: 'sailwing', name: 'Sailwing', kind: 'swarm', habit: 'flutter', role: 'pollinator', gentle: true,
    bio: 'Swallowtails (the scarce swallowtail Iphiclides podalirius): cream wings barred black like a sail\'s battens, blue lunules and an eyespot by each long tail.',
    web: 'Nectar from flowers; the caterpillars graze leaves. Birds take them on the wing; the eyespots and tails draw the strike away from the body.',
    biomes: ['meadow', 'jungle', 'savanna', 'highland', 'marsh', 'crystal', 'tundra'], count: [6, 11], active: 'day', speed: 2.2, shy: 2.5,
    display: { name: 'Hilltop Spiral', choosy: 0.4, bio: 'Swallowtails hilltop: males hold a summit and spiral up together round any rival or female that comes by, wings flashing.',
      moves: [{ k: 'dance', style: 'spin', dur: 3 }, { k: 'flare', dur: 1.5 }, { k: 'dance', style: 'circle', dur: 2.5 }] },
    genes: ['wings', 'plumes'] }),
  glassdarter: S({ id: 'glassdarter', name: 'Glass Darter', kind: 'swarm', habit: 'darter', role: 'predator', gentle: true,
    bio: 'Darters and emperors (Sympetrum, Anax imperator): an apple-green thorax, a sky-blue abdomen ringed black, four glass wings each beating on its own.',
    web: 'Hawks midges and mosquitoes on the wing; the nymphs hunt tadpoles under water. Birds and frogs take them.',
    biomes: ['marsh', 'coast', 'jungle', 'meadow', 'archipelago', 'tundra', 'ocean', 'reef'], count: [4, 7], active: 'day', speed: 7, shy: 3,
    call: { snd: 'bug-wing', k: 1.2, every: 6 },
    display: { name: 'Territory Patrol', choosy: 0.45, bio: 'A male darter patrols his stretch of water, hovers, and chases off every other male; a female he takes in tandem.',
      moves: [{ k: 'dance', style: 'wave', dur: 2 }, { k: 'dance', style: 'mirror', dur: 2.5 }] },
    genes: ['wings', 'keenEyes'] }),
  weaverant: S({ id: 'weaverant', name: 'Weaver Ant', kind: 'swarm', habit: 'trail', role: 'scavenger', gentle: true,
    bio: 'Weaver ants (Oecophylla smaragdina): orange workers that stitch leaf nests with silk spun by their own larvae, held like shuttles.',
    web: 'They tend sap-sucking bugs for honeydew and carry off anything small that dies; birds, lizards and pangolins raid them.',
    biomes: ['jungle', 'savanna', 'meadow', 'crystal', 'desert'], count: [26, 40], active: 'any', speed: 0.22, shy: 0.6,
    display: { name: 'Nuptial Flight', choosy: 0.2, bio: 'Weaver ants mate on the wing: winged queens and males leave the nest together after rain.',
      moves: [{ k: 'dance', style: 'circle', dur: 3 }] },
    genes: ['silk', 'mandibles'] }),
  ironhorn: S({ id: 'ironhorn', name: 'Ironhorn', kind: 'giant', habit: 'giant', role: 'grazer', gentle: true,
    bio: 'Rhinoceros beetles (Dynastes hercules, Chalcosoma): the pronotal horn closes on the cephalic horn like a pincer; males lift rivals and throw them.',
    web: 'Sap, fallen fruit and rotting wood; the grubs eat leaf litter. Few hunt the adults through that armour.',
    biomes: ['meadow', 'jungle', 'savanna', 'marsh'], count: [1, 2], active: 'dusk', speed: 0.45, shy: 4.5,
    defend: { act: 'hiss', snd: 'ab-hiss', flee: false },
    call: { snd: 'bug-buzz', k: 0.7, every: 14 },
    display: { name: 'Horn Duel', choosy: 0.5, bio: 'Male rhinoceros beetles fight for a female on a branch: they lock horns, lift and throw; the winner buzzes his wings over her.',
      moves: [{ k: 'approach' }, { k: 'bow', n: 3 }, { k: 'rattle', dur: 1.8 }, { k: 'flare', dur: 2.5 }] },
    genes: ['carapace', 'horn', 'mandibles'] }),
  lanternpede: S({ id: 'lanternpede', name: 'Lanternpede', kind: 'giant', habit: 'giant', role: 'predator', gentle: false,
    bio: 'Giant centipedes (Scolopendra gigantea): a red head, forcipules (venom claws) under it, a leg pair on every one of 21 segments, the trailing ultimate legs.',
    web: 'Hunts at night: large insects, lizards, frogs, even bats from cave ceilings. Its lantern spiracles warn; few hunt it.',
    biomes: ['jungle', 'crystal', 'ashland', 'marsh'], count: [1, 1], active: 'night', speed: 1.1, shy: 5,
    defend: { act: 'rear', snd: 'ab-snakehiss', flee: true },
    display: { name: 'Antenna Drumming', choosy: 0.6, bio: 'Centipedes court at a distance: the male spins a web pad with a spermatophore and taps the female\'s ultimate legs with his antennae.',
      moves: [{ k: 'approach' }, { k: 'drum', n: 8 }, { k: 'flash', dur: 2.5, col: 0xd7a856, hz: 1.5, glow: true }] },
    genes: ['venom', 'carapace', 'mandibles'] }),
  siegetail: S({ id: 'siegetail', name: 'Siegetail', kind: 'giant', habit: 'giant', role: 'predator', gentle: false,
    bio: 'Scorpions (Pandinus, and Parabuthus that sprays its venom): chelate pedipalps, eight legs, the metasoma curled over the back, a cuticle that fluoresces at night.',
    web: 'Ambushes insects and small animals at night, seizing them in the chelae and stinging what struggles. Owls and meerkats eat them.',
    biomes: ['desert', 'savanna', 'ashland', 'highland'], count: [1, 2], active: 'night', speed: 0.6, shy: 5,
    defend: { act: 'sting', snd: 'ab-snakehiss', flee: false },
    display: { name: 'Promenade a Deux', choosy: 0.55, bio: 'Scorpions dance: the male grips the female\'s chelae and walks her back and forth, juddering, until he finds ground for his spermatophore.',
      moves: [{ k: 'approach' }, { k: 'rattle', dur: 1.5 }, { k: 'dance', style: 'mirror', dur: 5 }, { k: 'bow', n: 2 }] },
    genes: ['venom', 'carapace', 'pincers'] }),
  mirecrawler: S({ id: 'mirecrawler', name: 'Mirecrawler', kind: 'giant', habit: 'giant', role: 'predator', gentle: true,
    bio: 'Octopuses that hunt between tide pools on land (Abdopus aculeatus) and the blue-ringed octopus\'s warning rings; eyes with bar pupils, skin that raises horns.',
    web: 'Crabs, snails and shrimp caught in the shallows and the mud at night; herons, eels and moray-like hunters take it.',
    biomes: ['marsh', 'coast', 'jungle', 'archipelago', 'reef', 'ocean'], count: [1, 2], active: 'dusk', speed: 0.5, shy: 4,
    defend: { act: 'ink', snd: 'ab-puff', flee: true },
    display: { name: 'Ring Flash', choosy: 0.45, bio: 'Octopuses court by colour: the male darkens, raises his skin and flashes his rings, reaching one arm toward the female.',
      moves: [{ k: 'approach' }, { k: 'flare', dur: 1.5 }, { k: 'flash', dur: 3, col: 0x6f99c5, hz: 2.5, glow: true }, { k: 'dance', style: 'wave', dur: 2 }] },
    genes: ['ink', 'chroma'] }),
};
export const BIOME_BUGS: Partial<Record<BiomeKey, string[]>> = {};
for (const b of Object.values(BUGS)) for (const k of b.biomes) (BIOME_BUGS[k] ??= []).push(b.id);
export const bugsFor = (biome: BiomeKey): BugSpecies[] => (BIOME_BUGS[biome] ?? BIOME_BUGS.meadow ?? []).map((id) => BUGS[id]);
