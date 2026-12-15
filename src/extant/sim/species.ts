// EXTANT species (DESIGN.md 14): every number the sim and the AI read about an animal. Pure data. Adult values; age
// scales mass (and with it reach, bite and stomach). `body` tells the placeholder body (game/placeholder.ts, src/life)
// how to stand in until the creatures team's models land.
export type Role = 'player' | 'prey' | 'predator' | 'apex';
export type Social = 'pack' | 'herd' | 'solo' | 'colony';
export type Part = 'crest' | 'sickle' | 'feathers' | 'horns' | 'plates' | 'club' | 'frill' | 'membranes' | 'sail' | 'tusks' | 'jaws';

export interface SpeciesDef {
  id: string; name: string; latin: string; blurb: string;
  playable: boolean; role: Role;
  /** body-plan family: cross-breeding needs the same family */
  family: 'theropod' | 'thyreo' | 'sauropodomorph' | 'suiform' | 'crocodyliform' | 'wyvern';
  mass: number; length: number;
  /** real minutes of a whole life (hatchling to death of old age) */
  lifeMin: number;
  /** digestive adaptation 0..1 per food class */
  diet: { meat: number; plant: number; carrion: number };
  speed: { sneak: number; walk: number; trot: number; run: number; swim: number };
  /** combat: bite strength 0..1, sharpness 0..1, armour 0..1 (fraction of damage stopped) */
  bite: number; sharp: number; armour: number;
  /** senses: smell, hearing, sight range (m) and field of view (deg) */
  senses: { smell: number; hear: number; see: number; fov: number };
  brood: { eggs: boolean; clutch: [number, number]; incubate: number };
  social: Social; group: [number, number];
  parts: Part[];
  /** attacks the body plan allows */
  attacks: ('bite' | 'claw' | 'charge' | 'tail')[];
  /** comfortable air temperature band (°C) */
  temp: [number, number];
  /** semi-aquatic: holds its breath long, fast in water */
  aquatic?: boolean; glides?: boolean;
  /** call pitch (1 = a 60 kg animal) and voice set */
  voice: { k: number; big: boolean };
  /** how the placeholder body stands in: src/life wild base genes, design sliders, colours */
  body: { plan: 'biped' | 'quadruped'; genes: string[]; s: [number, number, number, number, number, number, number, number]; cover: 'scales' | 'skin' | 'fur'; colors: [number, number, number, number, number]; pattern: string };
}

const S = (sneak: number, walk: number, trot: number, run: number, swim: number) => ({ sneak, walk, trot, run, swim });

export const SPECIES: Record<string, SpeciesDef> = {
  rhakka: {
    id: 'rhakka', name: 'Rhakka', latin: 'Cristoraptor socius', playable: true, role: 'player', family: 'theropod',
    blurb: 'A crested pack omnivore. Clever, fast, fragile alone: it eats what the pack can take and what the forest drops.',
    mass: 60, length: 3.2, lifeMin: 30, diet: { meat: 0.85, plant: 0.45, carrion: 0.45 }, speed: S(1.1, 1.7, 4, 9.5, 1.3),
    bite: 0.55, sharp: 0.8, armour: 0.1, senses: { smell: 70, hear: 90, see: 55, fov: 230 },
    brood: { eggs: true, clutch: [3, 5], incubate: 80 }, social: 'pack', group: [3, 5], parts: ['crest', 'sickle', 'feathers'],
    attacks: ['bite', 'claw'], temp: [12, 34], voice: { k: 1, big: false },
    body: { plan: 'biped', genes: ['vert_biped', 'leg_cursorial', 'crest'], s: [0.6, 0.55, 0.42, 0.62, 0.42, 0.55, 0.55, 0.8], cover: 'scales', colors: [0x5e5238, 0xb3a07a, 0x2e271c, 0x9c3b22, 0xc89a3a], pattern: 'stripes' },
  },
  ommuk: {
    id: 'ommuk', name: 'Ommuk', latin: 'Cornuscutum gravis', playable: true, role: 'player', family: 'thyreo',
    blurb: 'Three tonnes of horn and bone plate. Slow to grow, slow to die; nothing hunts an adult herd lightly.',
    mass: 3000, length: 6.4, lifeMin: 60, diet: { meat: 0.05, plant: 1, carrion: 0 }, speed: S(0.9, 1.3, 2.6, 5.6, 0.9),
    bite: 0.3, sharp: 0.3, armour: 0.65, senses: { smell: 55, hear: 60, see: 35, fov: 270 },
    brood: { eggs: true, clutch: [2, 3], incubate: 150 }, social: 'herd', group: [3, 4], parts: ['horns', 'plates', 'club'],
    attacks: ['charge', 'tail'], temp: [8, 32], voice: { k: 0.55, big: true },
    body: { plan: 'quadruped', genes: ['vert_quadruped', 'leg_pillar', 'osteoderms', 'horns', 'tail_club'], s: [0.8, 0.55, 0.75, 0.45, 0.85, 0.35, 0.6, 0.55], cover: 'skin', colors: [0x6a6250, 0xa89a7a, 0x3c372c, 0x8a7a52, 0x9a7a2a], pattern: 'mottled' },
  },
  skirl: {
    id: 'skirl', name: 'Skirl', latin: 'Planiderma vulturina', playable: true, role: 'player', family: 'theropod',
    blurb: 'A frilled gliding scavenger. It lives fast, smells death a kilometre off and stomachs what kills others.',
    mass: 8, length: 1.3, lifeMin: 10, diet: { meat: 0.65, plant: 0.25, carrion: 1 }, speed: S(1, 1.5, 3.6, 7.5, 0.7),
    bite: 0.35, sharp: 0.55, armour: 0.04, senses: { smell: 160, hear: 70, see: 70, fov: 260 },
    brood: { eggs: true, clutch: [2, 5], incubate: 40 }, social: 'colony', group: [3, 5], parts: ['frill', 'membranes'],
    attacks: ['bite'], temp: [14, 38], glides: true, voice: { k: 1.6, big: false },
    body: { plan: 'biped', genes: ['vert_biped', 'leg_cursorial', 'frill'], s: [0.2, 0.5, 0.35, 0.6, 0.35, 0.7, 0.5, 0.75], cover: 'scales', colors: [0x4e4a44, 0x9a9282, 0x26221e, 0xb0662a, 0xd0b050], pattern: 'spots' },
  },
  lofthorn: {
    id: 'lofthorn', name: 'Lofthorn', latin: 'Velodorsum migrans', playable: false, role: 'prey', family: 'sauropodomorph',
    blurb: 'A sail-backed long-neck grazer that walks the river every dry season.',
    mass: 1800, length: 8, lifeMin: 50, diet: { meat: 0, plant: 1, carrion: 0 }, speed: S(1, 1.5, 3.2, 6.8, 1.1),
    bite: 0.2, sharp: 0.1, armour: 0.2, senses: { smell: 60, hear: 80, see: 60, fov: 300 },
    brood: { eggs: true, clutch: [2, 4], incubate: 120 }, social: 'herd', group: [5, 8], parts: ['sail'],
    attacks: ['tail'], temp: [10, 36], voice: { k: 0.6, big: true },
    body: { plan: 'quadruped', genes: ['vert_quadruped', 'leg_sprawl', 'sail'], s: [0.85, 0.7, 0.45, 0.85, 0.5, 1, 0.35, 0.8], cover: 'skin', colors: [0x76674a, 0xa89a7c, 0x4a3e2a, 0x6e4a34, 0x6a5a2a], pattern: 'bands' },
  },
  wallowmaw: {
    id: 'wallowmaw', name: 'Wallowmaw', latin: 'Limnochoerus rex', playable: false, role: 'prey', family: 'suiform',
    blurb: 'A river hippo-beast. Placid on land, murderous in its pool.',
    mass: 2200, length: 4.6, lifeMin: 50, diet: { meat: 0.1, plant: 0.95, carrion: 0.1 }, speed: S(0.9, 1.2, 2.6, 5.2, 2.6),
    bite: 0.75, sharp: 0.5, armour: 0.4, senses: { smell: 50, hear: 60, see: 30, fov: 240 },
    brood: { eggs: false, clutch: [1, 1], incubate: 0 }, social: 'herd', group: [2, 4], parts: ['tusks'],
    attacks: ['bite', 'charge'], temp: [16, 40], aquatic: true, voice: { k: 0.5, big: true },
    body: { plan: 'quadruped', genes: ['vert_quadruped', 'leg_hooved', 'tusks'], s: [0.85, 0.5, 0.95, 0.3, 0.8, 0.2, 0.8, 0.2], cover: 'skin', colors: [0x5a4a44, 0x9a7a6a, 0x3a2e2a, 0x7a4a3a, 0x5a3a1a], pattern: 'plain' },
  },
  sawjaw: {
    id: 'sawjaw', name: 'Sawjaw', latin: 'Serrognathus palustris', playable: false, role: 'predator', family: 'crocodyliform',
    blurb: 'A semi-aquatic ambusher. It waits in the pools for anything that bends to drink.',
    mass: 450, length: 5.4, lifeMin: 60, diet: { meat: 1, plant: 0, carrion: 0.6 }, speed: S(0.7, 1, 2.2, 6.5, 4.2),
    bite: 0.95, sharp: 0.85, armour: 0.45, senses: { smell: 60, hear: 50, see: 40, fov: 200 },
    brood: { eggs: true, clutch: [4, 8], incubate: 120 }, social: 'solo', group: [1, 1], parts: ['jaws', 'plates'],
    attacks: ['bite', 'tail'], temp: [16, 38], aquatic: true, voice: { k: 0.7, big: true },
    body: { plan: 'quadruped', genes: ['vert_quadruped', 'leg_sprawl'], s: [0.7, 0.9, 0.6, 0.3, 0.55, 0.3, 0.75, 0.9], cover: 'scales', colors: [0x3e4232, 0x8a8462, 0x23261c, 0x5a5a3a, 0xb0a030], pattern: 'saddle' },
  },
  vireth: {
    id: 'vireth', name: 'Vireth', latin: 'Falcunguis turba', playable: false, role: 'predator', family: 'theropod',
    blurb: 'Feathered sickle-claw hunters that work in threes: one drives, two wait.',
    mass: 35, length: 2.5, lifeMin: 25, diet: { meat: 1, plant: 0, carrion: 0.4 }, speed: S(1.2, 1.9, 4.5, 10.5, 1),
    bite: 0.45, sharp: 0.95, armour: 0.06, senses: { smell: 80, hear: 90, see: 70, fov: 220 },
    brood: { eggs: true, clutch: [2, 4], incubate: 70 }, social: 'pack', group: [3, 3], parts: ['sickle', 'feathers'],
    attacks: ['bite', 'claw'], temp: [8, 32], voice: { k: 1.25, big: false },
    body: { plan: 'biped', genes: ['vert_biped', 'leg_cursorial', 'quills'], s: [0.45, 0.6, 0.35, 0.7, 0.35, 0.6, 0.5, 0.85], cover: 'scales', colors: [0x3a3430, 0x8a7c6a, 0x1e1a18, 0x6a2a2a, 0xd8c040], pattern: 'stripes' },
  },
  kharvos: {
    id: 'kharvos', name: 'Kharvos', latin: 'Draconipes tyrannus', playable: false, role: 'apex', family: 'wyvern',
    blurb: 'The valley\'s apex: fourteen metres of flightless wyvern. Its territory is the outcrops; its roar empties the plain.',
    mass: 9000, length: 14, lifeMin: 120, diet: { meat: 1, plant: 0, carrion: 0.7 }, speed: S(1.4, 2.2, 4, 7.5, 1.5),
    bite: 1, sharp: 0.85, armour: 0.6, senses: { smell: 120, hear: 120, see: 80, fov: 200 },
    brood: { eggs: true, clutch: [1, 2], incubate: 240 }, social: 'solo', group: [1, 1], parts: ['frill', 'crest', 'plates'],
    attacks: ['bite', 'tail'], temp: [5, 40], voice: { k: 0.35, big: true },
    body: { plan: 'biped', genes: ['vert_biped', 'leg_cursorial', 'frill', 'crest'], s: [1, 0.65, 0.8, 0.55, 0.75, 0.45, 0.8, 0.8], cover: 'scales', colors: [0x3a3633, 0x7a6e62, 0x1c1a18, 0x8a2418, 0xe0b030], pattern: 'mottled' },
  },
};

export const PLAYABLE = Object.values(SPECIES).filter((s) => s.playable).map((s) => s.id);

/** age stages by life fraction (DESIGN.md 2) */
export type Stage = 'hatchling' | 'juvenile' | 'subadult' | 'adult' | 'elder';
export const stageOf = (a: number): Stage => (a < 0.08 ? 'hatchling' : a < 0.25 ? 'juvenile' : a < 0.4 ? 'subadult' : a < 0.85 ? 'adult' : 'elder');
/** the mass fraction of the adult at life fraction a (fast early growth, full size at 0.4) */
export const growth = (a: number) => Math.min(1, 0.03 + 0.97 * Math.pow(Math.min(1, a / 0.4), 1.6));
/** size multiplier from the genome's size trait (0.5 = species baseline) */
export const sizeK = (g: Record<string, number | string>) => 0.75 + 0.55 * (Number(g.size ?? 0.5));
