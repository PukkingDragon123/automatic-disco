// COURTSHIP (fauna): each species woos its own way, as a programme of moves modelled on real animals' displays:
// crest and frill flares, colour and bioluminescent pattern flashes, dances (circling, strutting side by side, hopping,
// swaying, mirroring), bows and head-bobs, a gift fetched and offered, songs and calls (recorded animal calls only),
// quill rattles and foot drumming. runtime.ts performs them between a pair in the wild (game/ai.ts 'mate') and in a
// Breeding Pen (beasts/ranch.ts), where a display that wins the partner over raises the odds of conception.
//
//   DISPLAYS[species]    the species' display (bestiary ids, then birds and invertebrates as they register)
//   displayFor(design)   the display for any design: its species', else one by body plan and role
//   addDisplay(sp, d)    register another family's (src/life/avian, src/life/invert)
// Pure data.

export type Dance = 'circle' | 'strut' | 'hop' | 'sway' | 'mirror' | 'spin' | 'wave';
export type Move =
  /** walk up to the partner and square up */
  | { k: 'approach' }
  /** crest, frill, ruff, plumes or sail raised and spread (creature-art's flare morph; ears, tail and chest until then) */
  | { k: 'flare'; dur: number }
  /** the coat's pattern flashes in a colour (hz flashes a second); glow: bioluminescent spots light along the body */
  | { k: 'flash'; dur: number; col: number; hz: number; glow?: boolean }
  /** n bows (a lizard's push-up head-bob when quick) */
  | { k: 'bow'; n: number; quick?: boolean }
  | { k: 'dance'; style: Dance; dur: number }
  /** fetch something (a plant, a pebble, a morsel) and lay it before the partner */
  | { k: 'gift' }
  /** a recorded call or song, n times with a gap */
  | { k: 'song'; snd: string; n: number; gap: number; k2?: number }
  /** quills or plates shaken (a porcupine's rattle, a peacock's train shiver) */
  | { k: 'rattle'; dur: number }
  /** foot drumming: n thumps */
  | { k: 'drum'; n: number };
export interface Display {
  name: string;
  /** the real animals behind it */
  bio: string;
  moves: Move[];
  /** how choosy the partner is (0 easy .. 1 hard to please) */
  choosy: number;
}
const D = (d: Display) => d;
export const DISPLAYS: Record<string, Display> = {
  stiltwool: D({ name: 'Stilt Dance', choosy: 0.35, bio: 'Cranes: pairs bow, leap and toss their heads in a long duet.',
    moves: [{ k: 'approach' }, { k: 'bow', n: 2 }, { k: 'dance', style: 'hop', dur: 3.2 }, { k: 'song', snd: 'court-coo', n: 2, gap: 1.1, k2: 0.7 }, { k: 'bow', n: 1 }] }),
  woolpuff: D({ name: 'Puff and Drum', choosy: 0.25, bio: 'Rabbits and hares: the buck circles and thumps; the doe answers or bolts.',
    moves: [{ k: 'approach' }, { k: 'drum', n: 4 }, { k: 'dance', style: 'circle', dur: 3 }, { k: 'song', snd: 'court-chirp', n: 1, gap: 1, k2: 1.4 }, { k: 'flare', dur: 1.6 }] }),
  mossback: D({ name: 'Moss Offering', choosy: 0.3, bio: 'Gentoo penguins and bowerbirds: a gift of the best pebble or a choice morsel, laid down with a bow.',
    moves: [{ k: 'approach' }, { k: 'gift' }, { k: 'bow', n: 2 }, { k: 'song', snd: 'court-bellow', n: 1, gap: 2, k2: 1.3 }] }),
  scaleback: D({ name: 'Push-up Bob', choosy: 0.4, bio: 'Anoles and fence lizards: push-ups and head-bobs in a species code, the dewlap flashed.',
    moves: [{ k: 'approach' }, { k: 'bow', n: 5, quick: true }, { k: 'flash', dur: 1.6, col: 0xd86a3a, hz: 3 }, { k: 'bow', n: 4, quick: true }, { k: 'flare', dur: 1.2 }] }),
  gapejaw: D({ name: 'Throat Chorus', choosy: 0.3, bio: 'Frogs and toads: a male inflates the vocal sac and calls; the female walks to the best voice.',
    moves: [{ k: 'song', snd: 'court-croak', n: 3, gap: 0.9 }, { k: 'approach' }, { k: 'dance', style: 'sway', dur: 2 }, { k: 'song', snd: 'court-croak', n: 2, gap: 0.8 }] }),
  lancehorn: D({ name: 'Rut Strut', choosy: 0.45, bio: 'Red deer: the stag roars, parallel-walks beside the hind with head high, mane up.',
    moves: [{ k: 'song', snd: 'court-bellow', n: 1, gap: 2.5 }, { k: 'approach' }, { k: 'flare', dur: 2 }, { k: 'dance', style: 'strut', dur: 3.5 }, { k: 'song', snd: 'court-bellow', n: 1, gap: 2 }] }),
  gallowneck: D({ name: 'Neck Sway', choosy: 0.4, bio: 'Giraffes and herons: slow necking sways and stretches, the head lifted high.',
    moves: [{ k: 'approach' }, { k: 'dance', style: 'sway', dur: 3.5 }, { k: 'song', snd: 'court-caw', n: 2, gap: 0.8, k2: 0.8 }, { k: 'bow', n: 1 }] }),
  shellhunter: D({ name: 'Claw Wave', choosy: 0.45, bio: 'Fiddler crabs: the big claw waved in a species rhythm; snapping shrimp pop their claws.',
    moves: [{ k: 'approach' }, { k: 'dance', style: 'wave', dur: 3 }, { k: 'rattle', dur: 1.4 }, { k: 'flare', dur: 1.4 }] }),
  fanfin: D({ name: 'Sail Flash', choosy: 0.35, bio: 'Sailfish and anoles: the sail raised and its colours pulsed in waves.',
    moves: [{ k: 'approach' }, { k: 'flare', dur: 1.5 }, { k: 'flash', dur: 2.4, col: 0x4ab0c8, hz: 2 }, { k: 'dance', style: 'strut', dur: 2.5 }] }),
  gillnewt: D({ name: 'Tail Fan', choosy: 0.3, bio: 'Newts: the male fans scent at the female with a quivering tail, his crest up and his spots bright.',
    moves: [{ k: 'approach' }, { k: 'flare', dur: 1.5 }, { k: 'dance', style: 'wave', dur: 2.6 }, { k: 'flash', dur: 1.6, col: 0x7af0d0, hz: 1.5, glow: true }] }),
  spiracle: D({ name: 'Stridulation', choosy: 0.3, bio: 'Crickets and katydids: rasped songs, then a slow mirrored dance antenna to antenna.',
    moves: [{ k: 'song', snd: 'court-chirp', n: 3, gap: 0.6 }, { k: 'approach' }, { k: 'dance', style: 'mirror', dur: 3 }, { k: 'song', snd: 'court-chirp', n: 2, gap: 0.6 }] }),
  ribbon: D({ name: 'Firefly Code', choosy: 0.35, bio: 'Fireflies: each species flashes its own code in the dark; the female answers after a fixed delay.',
    moves: [{ k: 'flash', dur: 2, col: 0xb8ff70, hz: 1.2, glow: true }, { k: 'approach' }, { k: 'flash', dur: 2, col: 0xb8ff70, hz: 2.4, glow: true }, { k: 'dance', style: 'circle', dur: 2 }] }),
  reedneck: D({ name: 'Weed Dance', choosy: 0.4, bio: 'Great crested grebes: head-shaking, a gift of waterweed, and a rearing face-to-face dance.',
    moves: [{ k: 'approach' }, { k: 'dance', style: 'mirror', dur: 2 }, { k: 'gift' }, { k: 'dance', style: 'sway', dur: 2.4 }, { k: 'flare', dur: 1.2 }] }),
  knuckler: D({ name: 'Chest Drum', choosy: 0.5, bio: 'Gorillas: hooting that builds, then a run of chest beats; a strutting, side-on show of size.',
    moves: [{ k: 'song', snd: 'court-hoot', n: 2, gap: 0.9, k2: 1.3 }, { k: 'drum', n: 6 }, { k: 'approach' }, { k: 'dance', style: 'strut', dur: 2.6 }] }),
  duskwing: D({ name: 'Hover Song', choosy: 0.35, bio: 'Bats sing complex courtship songs; hammer-headed bats gather to honk at the females.',
    moves: [{ k: 'approach' }, { k: 'flare', dur: 1.4 }, { k: 'song', snd: 'court-song', n: 1, gap: 2, k2: 1.6 }, { k: 'dance', style: 'circle', dur: 2.5 }] }),
  // the titans (V9: rare colossi)
  grovebacker: D({ name: 'Shell Ram', choosy: 0.45, bio: 'Giant tortoises: the male bobs his head at the female, rams her shell, and bellows through the mounting.',
    moves: [{ k: 'approach' }, { k: 'bow', n: 3 }, { k: 'drum', n: 4 }, { k: 'song', snd: 'court-bellow', n: 2, gap: 1.6, k2: 0.5 }] }),
  mirewalker: D({ name: 'Neck Twining', choosy: 0.4, bio: 'Giraffes necking and trumpeter swans: necks swayed and wound together, a trumpeted call through the nasal arch.',
    moves: [{ k: 'approach' }, { k: 'dance', style: 'sway', dur: 4 }, { k: 'song', snd: 'court-bellow', n: 2, gap: 1.4, k2: 0.6 }, { k: 'bow', n: 1 }] }),
  cragstrider: D({ name: 'Vent Rumble', choosy: 0.5, bio: 'Elephants in musth: the bull stamps and rumbles; here the plated bands shiver and the spiracle vents flare.',
    moves: [{ k: 'approach' }, { k: 'drum', n: 6 }, { k: 'rattle', dur: 2 }, { k: 'flare', dur: 2 }] }),
};
/** register another family's displays */
export function addDisplay(sp: string, d: Display) { DISPLAYS[sp] = d; }

/** the display a design performs: its species' own, else one that fits its body plan and role */
export function displayFor(d: { beast?: string; plan: string; lineage?: string; genes: readonly string[]; name?: string }): Display {
  if (d.beast && DISPLAYS[d.beast]) return DISPLAYS[d.beast];
  const key = (d as { display?: string }).display;
  if (key && DISPLAYS[key]) return DISPLAYS[key];
  const glow = d.genes.includes('biolum') || d.genes.includes('lure');
  switch (d.plan) {
    case 'hexapod': return D({ name: 'Rasp and Mirror', choosy: 0.3, bio: 'Insects: a rasped or buzzed song, then a mirrored dance with the antennae touching.',
      moves: [{ k: 'song', snd: 'court-chirp', n: 2, gap: 0.6 }, { k: 'approach' }, { k: 'dance', style: 'mirror', dur: 2.6 }, glow ? { k: 'flash', dur: 1.6, col: 0xb8ff70, hz: 2, glow: true } : { k: 'flare', dur: 1.2 }] });
    case 'octopod': return D({ name: 'Leg Semaphore', choosy: 0.5, bio: 'Jumping and wolf spiders: legs raised and waved, abdomen bobbed, the ground drummed.',
      moves: [{ k: 'approach' }, { k: 'dance', style: 'wave', dur: 2.4 }, { k: 'drum', n: 5 }, { k: 'dance', style: 'hop', dur: 1.6 }] });
    case 'serpent': return D({ name: 'Coil Sway', choosy: 0.35, bio: 'Snakes and eels: the pair rise and sway together, body against body.',
      moves: [{ k: 'approach' }, { k: 'dance', style: 'sway', dur: 3.5 }, { k: 'dance', style: 'circle', dur: 2 }] });
    case 'gastropod': return D({ name: 'Slow Spiral', choosy: 0.2, bio: 'Land snails and slugs: a slow circling and touching that can last hours.',
      moves: [{ k: 'approach' }, { k: 'dance', style: 'circle', dur: 4 }, glow ? { k: 'flash', dur: 2, col: 0x7af0d0, hz: 1, glow: true } : { k: 'bow', n: 1 }] });
  }
  return D({ name: 'Bow and Circle', choosy: 0.3, bio: 'Many mammals: a call, a low approach with bows, then circling nose to tail.',
    moves: [{ k: 'song', snd: 'court-coo', n: 1, gap: 1.2 }, { k: 'approach' }, { k: 'bow', n: 2 }, { k: 'dance', style: 'circle', dur: 2.8 }] });
}
/** how long a display takes (seconds, without the approach walk) */
export function displayTime(d: Display): number {
  let t = 0;
  for (const m of d.moves) t += moveTime(m);
  return t;
}
export function moveTime(m: Move): number {
  switch (m.k) {
    case 'approach': return 0;
    case 'flare': case 'flash': case 'dance': case 'rattle': return m.dur;
    case 'bow': return m.n * (m.quick ? 0.42 : 1.1);
    case 'gift': return 4;
    case 'song': return m.n * m.gap + 0.4;
    case 'drum': return m.n * 0.28 + 0.3;
  }
}
