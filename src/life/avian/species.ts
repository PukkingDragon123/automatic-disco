// BIRDS (fauna): the lives of the fifteen species built by tools/blender/creatures/bird_make.py (models in
// birds.gen.ts). Each has its real bird behind it, the biomes it lives in, how it flocks and forages, when it is about,
// its call (a recorded CC0 call), its courtship display (a programme of courtship moves, life/courtship/defs.ts) and
// what a splice can take from it (genes the gene lab reads: wings, plumes, keen eyes).
//
//   BIRDS[id]            the species
//   BIOME_BIRDS[biome]   the species of each biome (three or more each)
//   birdsFor(biome)
// Pure data.
import type { BiomeKey } from '../../world/region';
import type { Display } from '../courtship/defs';

/** how it lives: flocking songbirds, soaring raptors, waders in the shallows, ground birds, seabirds, night hunters */
export type Habit = 'flock' | 'aerial' | 'soar' | 'wader' | 'ground' | 'sea' | 'night';
export interface BirdSpecies {
  id: string; name: string;
  /** the real birds behind it */
  bio: string;
  habit: Habit;
  biomes: BiomeKey[];
  /** flock size (min, max) */
  flock: [number, number];
  /** when it is about: day, night, or dawn and dusk */
  active: 'day' | 'night' | 'dusk';
  /** where it rests: tree crowns, rocks, the ground, the water's edge */
  perch: 'tree' | 'rock' | 'ground' | 'shore';
  /** cruising speed (m/s), wingbeats a second, the share of flight spent gliding, cruising height over the ground (m) */
  speed: number; flap: number; glide: number; alt: [number, number];
  /** how near a threat comes before it flies (m) */
  shy: number;
  /** its call: a recorded call (audio id), its pitch and how often (seconds between calls, a flock's) */
  call: { snd: string; k: number; every: number };
  /** walks (striding waders, pigeons, crows) or hops (small songbirds) on the ground */
  gait: 'walk' | 'hop';
  display: Display;
  /** what a splice can take from it */
  genes: string[];
}

const S = (b: BirdSpecies) => b;
export const BIRDS: Record<string, BirdSpecies> = {
  emberfinch: S({ id: 'emberfinch', name: 'Ember Finch', habit: 'flock', biomes: ['meadow', 'savanna', 'jungle', 'ashland', 'desert'], flock: [6, 12], active: 'day', perch: 'tree',
    bio: 'Rosefinches and red bishops: seed-eating flocks that bound low over grass, the males crested and ember-red.',
    speed: 7, flap: 14, glide: 0.25, alt: [2, 6], shy: 7, call: { snd: 'court-chirp', k: 1.5, every: 3 }, gait: 'hop',
    display: { name: 'Crest Hop', choosy: 0.3, bio: 'Bishops and weavers: the male fluffs, raises his crest and bounces round the female, singing.',
      moves: [{ k: 'flare', dur: 1.2 }, { k: 'song', snd: 'court-song', n: 2, gap: 0.9, k2: 1.4 }, { k: 'dance', style: 'hop', dur: 2.2 }, { k: 'bow', n: 2, quick: true }] },
    genes: ['wings', 'plumes'] }),
  ribbonswallow: S({ id: 'ribbonswallow', name: 'Ribbon Swallow', habit: 'aerial', biomes: ['meadow', 'marsh', 'coast'], flock: [5, 10], active: 'day', perch: 'tree',
    bio: 'Barn swallows: they hawk insects on the wing in fast low sweeps, steel-blue above, the tail drawn out in streamers.',
    speed: 11, flap: 9, glide: 0.45, alt: [1.5, 7], shy: 5, call: { snd: 'court-chirp', k: 1.8, every: 2.5 }, gait: 'hop',
    display: { name: 'Streamer Flight', choosy: 0.45, bio: 'Swallows: females choose the males with the longest, most even streamers; he sings and spreads them.',
      moves: [{ k: 'song', snd: 'court-song', n: 2, gap: 0.8, k2: 1.6 }, { k: 'flare', dur: 1.6 }, { k: 'bow', n: 1 }] },
    genes: ['wings', 'plumes'] }),
  prismsunbird: S({ id: 'prismsunbird', name: 'Prism Sunbird', habit: 'flock', biomes: ['jungle', 'crystal'], flock: [3, 6], active: 'day', perch: 'tree',
    bio: 'Sunbirds and birds-of-paradise: nectar-sippers with a flashing iridescent gorget and two racket-tipped tail wires.',
    speed: 6, flap: 22, glide: 0.1, alt: [2, 7], shy: 6, call: { snd: 'court-chirp', k: 2, every: 2.5 }, gait: 'hop',
    display: { name: 'Gorget Flash', choosy: 0.5, bio: 'Birds-of-paradise: the male turns his gorget to the light, wires raised, in a jerky dance on the branch.',
      moves: [{ k: 'flare', dur: 1.4 }, { k: 'flash', dur: 2, col: 0xa98aa0, hz: 3 }, { k: 'dance', style: 'sway', dur: 2 }, { k: 'song', snd: 'court-song', n: 1, gap: 1, k2: 1.8 }] },
    genes: ['plumes', 'keenEyes'] }),
  cragraven: S({ id: 'cragraven', name: 'Crag Raven', habit: 'flock', biomes: ['highland', 'tundra', 'desert', 'crystal', 'ashland'], flock: [3, 6], active: 'day', perch: 'rock',
    bio: 'Common ravens: clever scavenging gangs that patrol crags and follow hunters to their kills.',
    speed: 9, flap: 4, glide: 0.5, alt: [4, 14], shy: 10, call: { snd: 'court-caw', k: 0.8, every: 5 }, gait: 'walk',
    display: { name: 'Bow and Tumble', choosy: 0.4, bio: 'Ravens: pairs bow, fluff their throat hackles, preen each other and tumble together in flight.',
      moves: [{ k: 'flare', dur: 1.2 }, { k: 'bow', n: 3 }, { k: 'song', snd: 'court-caw', n: 2, gap: 0.9, k2: 0.75 }] },
    genes: ['wings', 'keenEyes'] }),
  lyrestrider: S({ id: 'lyrestrider', name: 'Lyre Strider', habit: 'ground', biomes: ['meadow', 'highland', 'jungle'], flock: [1, 3], active: 'day', perch: 'ground',
    bio: 'Lyrebirds: big forest-floor scratchers; the male throws his lyre-shaped tail over his back and mimics every voice he knows.',
    speed: 6, flap: 7, glide: 0.4, alt: [1.5, 4], shy: 9, call: { snd: 'court-song', k: 0.9, every: 6 }, gait: 'walk',
    display: { name: 'Lyre Veil', choosy: 0.4, bio: 'Lyrebirds: the tail swept forward over the head like a veil, the male dancing and mimicking on his mound.',
      moves: [{ k: 'song', snd: 'court-song', n: 2, gap: 1.2, k2: 0.9 }, { k: 'flare', dur: 2.4 }, { k: 'dance', style: 'strut', dur: 2 }, { k: 'rattle', dur: 1 }] },
    genes: ['plumes'] }),
  frostgrouse: S({ id: 'frostgrouse', name: 'Frost Grouse', habit: 'ground', biomes: ['tundra', 'highland'], flock: [4, 9], active: 'day', perch: 'ground',
    bio: 'Ptarmigan in winter: snow-white grouse with feathered feet, crouching still until flushed in a whirr of wings.',
    speed: 9, flap: 12, glide: 0.4, alt: [1.2, 4], shy: 5, call: { snd: 'court-gobble', k: 1.3, every: 7 }, gait: 'walk',
    display: { name: 'Comb Strut', choosy: 0.35, bio: 'Grouse: the cock swells his red combs, fans his tail and struts and rattles before the hens.',
      moves: [{ k: 'flare', dur: 1.6 }, { k: 'dance', style: 'strut', dur: 2.4 }, { k: 'song', snd: 'court-gobble', n: 2, gap: 0.9, k2: 1.2 }, { k: 'rattle', dur: 1 }] },
    genes: ['plumes', 'wings'] }),
  haloplume: S({ id: 'haloplume', name: 'Halo Peafowl', habit: 'ground', biomes: ['jungle', 'savanna'], flock: [2, 4], active: 'day', perch: 'tree',
    bio: 'Peafowl: the cock raises a train of a hundred eyes into a shivering fan and turns it on the hen.',
    speed: 6, flap: 6, glide: 0.4, alt: [2, 6], shy: 8, call: { snd: 'court-peacock', k: 1, every: 9 }, gait: 'walk',
    display: { name: 'Train Shiver', choosy: 0.55, bio: 'Peafowl: the train raised and fanned, then shivered so its eyes shimmer; he turns his back, then spins to face her.',
      moves: [{ k: 'flare', dur: 2.6 }, { k: 'rattle', dur: 1.6 }, { k: 'dance', style: 'spin', dur: 1.6 }, { k: 'song', snd: 'court-peacock', n: 1, gap: 1.5 }] },
    genes: ['plumes', 'keenEyes'] }),
  sickleheron: S({ id: 'sickleheron', name: 'Sickle Heron', habit: 'wader', biomes: ['marsh', 'coast', 'jungle', 'reef'], flock: [1, 2], active: 'day', perch: 'shore',
    bio: 'Grey and purple herons: they stand motionless in the shallows, then stab; slow deep wingbeats, the neck drawn in.',
    speed: 6, flap: 2.6, glide: 0.35, alt: [3, 10], shy: 11, call: { snd: 'court-croak', k: 0.7, every: 12 }, gait: 'walk',
    display: { name: 'Plume Stretch', choosy: 0.4, bio: 'Herons: the stretch display, bill to the sky, plumes raised, then a deep bow with a snap of the bill.',
      moves: [{ k: 'flare', dur: 1.8 }, { k: 'bow', n: 2 }, { k: 'song', snd: 'court-croak', n: 1, gap: 1.2, k2: 0.7 }] },
    genes: ['keenEyes', 'wings'] }),
  sunibis: S({ id: 'sunibis', name: 'Sun Ibis', habit: 'wader', biomes: ['marsh', 'savanna', 'coast'], flock: [5, 10], active: 'day', perch: 'tree',
    bio: 'Scarlet ibises: flocks that probe the mud with long curved bills, flying in skeins of red.',
    speed: 8, flap: 4, glide: 0.4, alt: [3, 9], shy: 8, call: { snd: 'court-croak', k: 1.2, every: 8 }, gait: 'walk',
    display: { name: 'Bill Shake', choosy: 0.3, bio: 'Ibises: the male shakes a stick and bows; pairs preen and point their bills skyward together.',
      moves: [{ k: 'gift' }, { k: 'bow', n: 2 }, { k: 'flare', dur: 1.2 }] },
    genes: ['wings'] }),
  crowncrane: S({ id: 'crowncrane', name: 'Crown Crane', habit: 'wader', biomes: ['savanna', 'marsh', 'highland'], flock: [2, 5], active: 'day', perch: 'ground',
    bio: 'Grey crowned cranes: a golden bristle crown and a red wattle; pairs dance, bowing and leaping with spread wings.',
    speed: 9, flap: 2.8, glide: 0.4, alt: [4, 12], shy: 12, call: { snd: 'court-caw', k: 0.6, every: 10 }, gait: 'walk',
    display: { name: 'Crown Dance', choosy: 0.35, bio: 'Cranes: the pair bow, leap with half-open wings, toss grass and call in duet.',
      moves: [{ k: 'bow', n: 2 }, { k: 'dance', style: 'hop', dur: 3 }, { k: 'flare', dur: 1.4 }, { k: 'song', snd: 'court-caw', n: 2, gap: 1, k2: 0.6 }] },
    genes: ['plumes', 'wings'] }),
  galekite: S({ id: 'galekite', name: 'Gale Kite', habit: 'soar', biomes: ['savanna', 'highland', 'desert', 'tundra', 'meadow', 'crystal', 'ashland'], flock: [1, 2], active: 'day', perch: 'tree',
    bio: 'Red kites: they hang on the wind on slotted wings, steering with the forked tail, and drop on small prey.',
    speed: 9, flap: 3, glide: 0.85, alt: [14, 30], shy: 14, call: { snd: 'court-caw', k: 1.5, every: 14 }, gait: 'walk',
    display: { name: 'Sky Dance', choosy: 0.4, bio: 'Kites and eagles: the pair soar in tandem, dive and lock talons; on the perch, wings mantled and tail fanned.',
      moves: [{ k: 'flare', dur: 1.6 }, { k: 'song', snd: 'court-caw', n: 2, gap: 0.8, k2: 1.5 }, { k: 'bow', n: 1 }] },
    genes: ['keenEyes', 'wings'] }),
  duskowl: S({ id: 'duskowl', name: 'Dusk Owl', habit: 'night', biomes: ['meadow', 'jungle', 'tundra', 'highland', 'marsh'], flock: [1, 2], active: 'night', perch: 'tree',
    bio: 'Eagle owls: silent night hunters with a facial disc that funnels sound, forward orange eyes and ear tufts.',
    speed: 7, flap: 3, glide: 0.55, alt: [3, 9], shy: 9, call: { snd: 'court-hoot', k: 0.9, every: 10 }, gait: 'walk',
    display: { name: 'Duet Hoot', choosy: 0.3, bio: 'Owls: the pair duet at dusk, bowing with puffed white throats; he brings her prey.',
      moves: [{ k: 'song', snd: 'court-hoot', n: 2, gap: 1.2, k2: 0.9 }, { k: 'flare', dur: 1.4 }, { k: 'bow', n: 2 }, { k: 'gift' }] },
    genes: ['keenEyes', 'wings'] }),
  brinegull: S({ id: 'brinegull', name: 'Brine Gull', habit: 'sea', biomes: ['coast', 'archipelago', 'ocean', 'reef'], flock: [4, 9], active: 'day', perch: 'shore',
    bio: 'Herring gulls: noisy flocks that wheel over the shore and loaf on the rocks; the chick pecks the red spot to be fed.',
    speed: 9, flap: 3.4, glide: 0.6, alt: [3, 12], shy: 7, call: { snd: 'court-caw', k: 1.3, every: 4 }, gait: 'walk',
    display: { name: 'Long Call', choosy: 0.3, bio: 'Gulls: head thrown back in the long call, then head-tossing and a choking bow to the mate.',
      moves: [{ k: 'song', snd: 'court-caw', n: 3, gap: 0.6, k2: 1.3 }, { k: 'bow', n: 2 }, { k: 'gift' }] },
    genes: ['wings'] }),
  azurebooby: S({ id: 'azurebooby', name: 'Azure-foot Booby', habit: 'sea', biomes: ['reef', 'archipelago', 'coast', 'ocean'], flock: [3, 7], active: 'day', perch: 'shore',
    bio: 'Blue-footed boobies: plunge-divers that fold their wings and spear into the sea; the bluer the feet, the healthier the bird.',
    speed: 9, flap: 4, glide: 0.5, alt: [4, 14], shy: 6, call: { snd: 'court-coo', k: 1.4, every: 6 }, gait: 'walk',
    display: { name: 'Blue-foot Parade', choosy: 0.45, bio: 'Blue-footed boobies: the male high-steps to show off his feet, then sky-points, wings and tail raised, whistling.',
      moves: [{ k: 'dance', style: 'strut', dur: 2.6 }, { k: 'flare', dur: 1.6 }, { k: 'song', snd: 'court-coo', n: 2, gap: 0.8, k2: 1.4 }, { k: 'gift' }] },
    genes: ['wings', 'keenEyes'] }),
  wavealbatross: S({ id: 'wavealbatross', name: 'Wave Albatross', habit: 'sea', biomes: ['ocean', 'archipelago'], flock: [1, 3], active: 'day', perch: 'shore',
    bio: 'Wandering albatrosses: three-metre wings that dynamic-soar over the swell for hours without a wingbeat.',
    speed: 13, flap: 1.6, glide: 0.95, alt: [3, 16], shy: 10, call: { snd: 'court-bellow', k: 1.4, every: 14 }, gait: 'walk',
    display: { name: 'Wing Spread Dance', choosy: 0.5, bio: 'Albatrosses: pairs face off, spread their huge wings, clack bills, sky-call and bow in a long duet.',
      moves: [{ k: 'flare', dur: 2 }, { k: 'dance', style: 'mirror', dur: 2.4 }, { k: 'song', snd: 'court-bellow', n: 1, gap: 1.6, k2: 1.4 }, { k: 'bow', n: 2 }] },
    genes: ['wings'] }),
};

/** each biome's birds (three or more) */
export const BIOME_BIRDS: Partial<Record<BiomeKey, string[]>> = {};
for (const b of Object.values(BIRDS)) for (const k of b.biomes) (BIOME_BIRDS[k] ??= []).push(b.id);
export const birdsFor = (biome: BiomeKey): BirdSpecies[] => (BIOME_BIRDS[biome] ?? BIOME_BIRDS.meadow ?? []).map((id) => BIRDS[id]);
