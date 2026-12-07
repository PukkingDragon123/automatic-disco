// WEIRD ABILITIES (fauna): what an animal can do beyond biting, as data. Each one is modelled on a real animal's trick
// (or, for the few originals, on real chemistry and physics), carried by a gene tag that rides on one genome slot's
// allele, so it is bred and spliced like any body region: a Scaleback's head allele carries the blood squirt, and a
// beast given that head by the Splice Rig squirts blood from its eyes too. runtime.ts fires them (AI triggers,
// cooldowns, costs, effects), fx.ts draws them and sounds.ts registers their recorded sounds.
//
//   ABILITIES[id]          the definition (gene tag `ab_<id>`, trigger, cooldown, cost, reach, effect, socket, look)
//   CARRIERS[species]      the wild species that carry an ability and on which genome slot's allele
//   abilityOfTag(tag)      the definition behind a gene tag
//   abilitiesOfDesign(d)   what a life/design.ts Design can do (its bestiary species' carriers + gene markers)
//
// Pure data: no three.js, no game. The gene tags are listed again in life/genesBio.ts (ABILITY_GENES) for the lab.

/** when the AI reaches for it */
export type Trigger = 'threat' | 'defend' | 'hunt';
/** where on the body it comes from (creature-art's named sockets; the rig's bones until those land) */
export type Socket = 'eyes' | 'mouth' | 'tail' | 'back' | 'body' | 'feet' | 'head';
/** the genome slot an ability's allele rides on (beasts/genome.ts Slot, repeated here to keep this file pure) */
export type AbSlot = 'head' | 'jaw' | 'torso' | 'forelimbs' | 'hindlimbs' | 'back' | 'rump' | 'tail' | 'cover' | 'organ';
/** what it does to what it reaches */
export type Effect =
  /** a jet or a spray at one target: damage, then a status on it */
  | { k: 'jet'; dmg: number; status?: Status; dur?: number; drops: number; speed: number }
  /** a cone in front: everything in it */
  | { k: 'cone'; dmg: number; status?: Status; dur?: number; half: number }
  /** everything within reach of the user (a blast, a shock, a stomp) */
  | { k: 'blast'; dmg: number; status?: Status; dur?: number; knock: number }
  /** a cloud left where the user stood: what is inside loses its target */
  | { k: 'cloud'; status: Status; dur: number; life: number; radius: number }
  /** a volley of projectiles (physics bodies) at the target */
  | { k: 'volley'; dmg: number; n: number; speed: number; status?: Status; dur?: number }
  /** on itself: hidden, lit, a decoy dropped */
  | { k: 'self'; status: SelfStatus; dur: number };
/** what an effect leaves on a target */
export type Status = 'repelled' | 'stunned' | 'blinded' | 'burned' | 'confused' | 'glued' | 'poisoned' | 'bleeding' | 'oiled' | 'dazzled';
/** what a self-effect does to the user */
export type SelfStatus = 'camouflaged' | 'luring' | 'decoy';

export interface AbilityDef {
  id: string;
  /** its gene tag (genome alleles carry it as `ab`; genesBio lists it) */
  tag: string;
  name: string;
  /** the real animal it comes from, and how that animal does it */
  bio: string;
  /** one line for the beast card and the codex */
  desc: string;
  /** when the AI uses it (first is the main one) */
  triggers: Trigger[];
  /** seconds before it can be used again */
  cooldown: number;
  /** what it costs: food (energy 0..1) and blood (a share of max hp); a self-detonation costs the life */
  cost: { hunger?: number; blood?: number; life?: true };
  /** metres: how far it reaches (the AI uses it inside this) */
  reach: number;
  /** the user must be at least this big (relative body length, m) for its anatomy to work */
  minLen?: number;
  effect: Effect;
  socket: Socket;
  /** how it is drawn (fx.ts) and heard (sounds.ts ids) */
  look: { fx: FxKind; col: number; col2?: number; snd?: string[] };
  /** an original of this world (not one real animal's trick) */
  original?: true;
}
export type FxKind = 'eyeJets' | 'burst' | 'boilSpray' | 'arcs' | 'inkCloud' | 'quills' | 'lure' | 'chroma' | 'shock' | 'spit' | 'spores' | 'quake' | 'oilVomit' | 'tailDrop' | 'mirror';

const A = (d: Omit<AbilityDef, 'tag'>): AbilityDef => ({ ...d, tag: 'ab_' + d.id });

export const ABILITY_LIST: AbilityDef[] = [
  A({
    id: 'blood_squirt', name: 'Ocular Blood Squirt', socket: 'eyes', triggers: ['threat'], cooldown: 25, cost: { blood: 0.06 }, reach: 2.2,
    bio: 'Horned lizards (Phrynosoma) shut the veins leaving the head until the pressure bursts sinuses in the eyelids: a jet of blood up to 1.5 m, foul-tasting to dogs and coyotes.',
    desc: 'Squirts jets of foul blood from its eyelids. A predator that tastes it lets go and backs off.',
    effect: { k: 'jet', dmg: 1, status: 'repelled', dur: 8, drops: 26, speed: 5.5 },
    look: { fx: 'eyeJets', col: 0x9a1210, col2: 0xd8402c, snd: ['ab-squirt'] },
  }),
  A({
    id: 'autothysis', name: 'Autothysis', socket: 'body', triggers: ['defend', 'threat'], cooldown: 0, cost: { life: true }, reach: 2.6,
    bio: 'The exploding ants of Borneo (Colobopsis explodens) contract their gaster until it ruptures, spraying sticky yellow toxic glue from oversized mandibular glands over the attacker. The worker dies; the colony lives.',
    desc: 'Bursts its own swollen glands when the herd is attacked: kills itself, glues and blasts everything round it.',
    effect: { k: 'blast', dmg: 34, status: 'glued', dur: 6, knock: 7 },
    look: { fx: 'burst', col: 0xd8b028, col2: 0x9a1210, snd: ['ab-burst', 'ab-pop'] },
  }),
  A({
    id: 'bombardier', name: 'Bombardier Spray', socket: 'tail', triggers: ['threat', 'defend'], cooldown: 18, cost: { hunger: 0.08 }, reach: 3.2,
    bio: 'Bombardier beetles (Brachinini) mix hydroquinone and hydrogen peroxide with catalases in an armoured chamber: the mix boils and pops out of the abdomen tip as a pulsed jet at 100 C, aimed over the shoulder.',
    desc: 'Fires pulses of boiling chemical spray from its rear. Scalds and sends attackers running.',
    effect: { k: 'cone', dmg: 9, status: 'burned', dur: 4, half: 0.5 },
    look: { fx: 'boilSpray', col: 0xf0e8c0, col2: 0xd89a30, snd: ['ab-hiss', 'ab-pop'] },
  }),
  A({
    id: 'electric', name: 'Electric Discharge', socket: 'body', triggers: ['hunt', 'threat'], cooldown: 14, cost: { hunger: 0.12 }, reach: 4.5,
    bio: 'Electric eels (Electrophorus) stack thousands of electrocytes like batteries: 600 V pulses that lock a prey animal\'s muscles; they leap from the water to press the shock into a threat.',
    desc: 'Discharges stacked electric organs: stuns everything near it, worse for anything standing in water.',
    effect: { k: 'blast', dmg: 7, status: 'stunned', dur: 2.6, knock: 0 },
    look: { fx: 'arcs', col: 0x9ad8ff, col2: 0xe8f8ff, snd: ['zap'] },
  }),
  A({
    id: 'ink_cloud', name: 'Ink Cloud', socket: 'tail', triggers: ['threat'], cooldown: 30, cost: { hunger: 0.1 }, reach: 5,
    bio: 'Cuttlefish and squid (Sepia, Loligo) squirt melanin ink from a sac by the anus: a dark cloud, or a mucus-bound blob the shape of the animal (a pseudomorph) that the predator strikes while the real one jets away.',
    desc: 'Blows a cloud of dark sepia smoke and slips away inside it. Pursuers lose it.',
    effect: { k: 'cloud', status: 'blinded', dur: 5, life: 9, radius: 3.2 },
    look: { fx: 'inkCloud', col: 0x1a1620, col2: 0x3a2e38, snd: ['ab-puff', 'ab-bubble'] },
  }),
  A({
    id: 'quill_volley', name: 'Quill Volley', socket: 'back', triggers: ['threat', 'defend'], cooldown: 20, cost: { hunger: 0.06 }, reach: 7,
    bio: 'Crested porcupines (Hystrix) rattle, then lash backwards so the loosely anchored barbed quills drive in and break off; tarantulas kick clouds of barbed urticating hairs off the abdomen at a face.',
    desc: 'Rattles its quills, then lashes a volley of barbed spines that stick and bleed.',
    effect: { k: 'volley', dmg: 4, n: 7, speed: 13, status: 'bleeding', dur: 5 },
    look: { fx: 'quills', col: 0xe0d4b0, col2: 0x2a2018, snd: ['ab-quill', 'ab-whoosh'] },
  }),
  A({
    id: 'glow_lure', name: 'Glowing Lure', socket: 'head', triggers: ['hunt'], cooldown: 26, cost: { hunger: 0.05 }, reach: 14,
    bio: 'Anglerfish dangle a bioluminescent esca full of glowing bacteria in front of the jaws; New Zealand glow-worms (Arachnocampa) shine blue-green to pull midges into silk snares.',
    desc: 'Lights a pulsing lure on its brow. Small animals wander to it, into the jaws.',
    effect: { k: 'self', status: 'luring', dur: 12 },
    look: { fx: 'lure', col: 0x7af0d0, col2: 0xd8fff0 },
  }),
  A({
    id: 'chroma_camo', name: 'Chromatophore Camouflage', socket: 'body', triggers: ['threat', 'hunt'], cooldown: 22, cost: { hunger: 0.04 }, reach: 12,
    bio: 'Cuttlefish (Sepia officinalis) open and shut millions of pigment sacs with muscles in under a second: dark bands roll over the skin ("passing clouds") and then the whole body takes the ground\'s colour and texture.',
    desc: 'Rolls dark bands over its skin, then takes the ground\'s colour. Hunters lose sight of it.',
    effect: { k: 'self', status: 'camouflaged', dur: 12 },
    look: { fx: 'chroma', col: 0x3a2a20, col2: 0xe8c890 },
  }),
  A({
    id: 'sonic_snap', name: 'Cavitation Snap', socket: 'mouth', triggers: ['hunt', 'threat'], cooldown: 10, cost: { hunger: 0.05 }, reach: 5,
    bio: 'Pistol shrimp (Alpheidae) cock a claw and snap it shut so fast a cavitation bubble forms and collapses: 218 dB, a flash of light, a shock that stuns small fish.',
    desc: 'Snaps its jaw shut hard enough to burst a shock bubble: a crack that stuns and knocks down what is in front.',
    effect: { k: 'cone', dmg: 6, status: 'stunned', dur: 2, half: 0.45 },
    look: { fx: 'shock', col: 0xf0f4ff, col2: 0xc8d8e8, snd: ['ab-snap'] },
  }),
  A({
    id: 'venom_spit', name: 'Venom Spit', socket: 'mouth', triggers: ['threat', 'defend', 'hunt'], cooldown: 16, cost: { hunger: 0.05 }, reach: 3,
    bio: 'Spitting cobras (Naja nigricollis, N. pallida) force venom through forward-facing fang openings in two jets, wiggling the head so the spray covers the eyes 2-3 m away: blinding pain.',
    desc: 'Spits twin jets of venom at the eyes. The target is blinded and poisoned.',
    effect: { k: 'jet', dmg: 3, status: 'blinded', dur: 6, drops: 20, speed: 7 },
    look: { fx: 'spit', col: 0xd8e0b0, col2: 0x8aa040, snd: ['ab-snakehiss', 'ab-spit'] },
  }),
  A({
    id: 'tail_drop', name: 'Tail Drop', socket: 'tail', triggers: ['threat'], cooldown: 120, cost: { blood: 0.08 }, reach: 2.5,
    bio: 'Skinks, geckos and spiny mice shed the tail along fracture planes (caudal autotomy); the dropped tail keeps thrashing for minutes and the predator goes for it.',
    desc: 'Drops its tail, which keeps writhing. The predator takes the decoy; the tail grows back.',
    effect: { k: 'self', status: 'decoy', dur: 10 },
    look: { fx: 'tailDrop', col: 0x9a1210, snd: ['ab-twig', 'ab-squirt'] },
  }),
  A({
    id: 'stomach_oil', name: 'Stomach-Oil Vomit', socket: 'mouth', triggers: ['threat', 'defend'], cooldown: 18, cost: { hunger: 0.1 }, reach: 2.8,
    bio: 'Fulmar chicks and petrels (Procellariidae) projectile-vomit a stinking wax-ester stomach oil at intruders; it mats feathers and fur, and can ground a bird.',
    desc: 'Projectile-vomits stinking stomach oil. It mats the attacker, slowing it, and drives it off.',
    effect: { k: 'jet', dmg: 2, status: 'oiled', dur: 8, drops: 30, speed: 4.5 },
    look: { fx: 'oilVomit', col: 0xc8a040, col2: 0x8a6a20, snd: ['ab-vomit'] },
  }),
  // ---------------------------------------------------------------------------------------- originals of this world
  A({
    id: 'dreamspore', name: 'Dreamspore Cough', socket: 'mouth', triggers: ['threat', 'defend'], cooldown: 28, cost: { hunger: 0.06 }, reach: 4, original: true,
    bio: 'An original. Like a puffball fungus that a host animal farms on its back: the moss mat sporulates when the animal heaves and coughs, and the spores carry a psychoactive alkaloid (like ergot) that scrambles the senses of what breathes them.',
    desc: 'Coughs up a gold cloud of spores from the moss on its back. What breathes it wanders off in a daze.',
    effect: { k: 'cloud', status: 'confused', dur: 7, life: 7, radius: 3.6 },
    look: { fx: 'spores', col: 0xd8c050, col2: 0x8aa040, snd: ['ab-cough'] },
  }),
  A({
    id: 'quake_drum', name: 'Quake Drum', socket: 'feet', triggers: ['defend', 'threat'], cooldown: 24, cost: { hunger: 0.07 }, reach: 5.5, minLen: 0.9, original: true,
    bio: 'An original, from elephants\' seismic rumbles and the foot-drumming of kangaroo rats and rabbits: it rears and slams both forefeet down, a ground wave the herd feels as an alarm and attackers as a blow that knocks them off their feet.',
    desc: 'Rears and slams the ground: a shock ring that knocks attackers off their feet and warns the herd.',
    effect: { k: 'blast', dmg: 5, status: 'stunned', dur: 1.6, knock: 5 },
    look: { fx: 'quake', col: 0x8a7458, col2: 0xc8b090, snd: ['ab-thud'] },
  }),
  A({
    id: 'sun_mirror', name: 'Sunflare Mirror', socket: 'head', triggers: ['threat', 'hunt'], cooldown: 20, cost: { hunger: 0.04 }, reach: 9, original: true,
    bio: 'An original, from the reflective tapetum of a cat\'s eye and the guanine-crystal mirrors of fish scales and scallop eyes: a dished crest of mirror crystal that it tilts to throw the sun into an attacker\'s eyes. It only works in daylight.',
    desc: 'Tilts a mirror crest to flash the sun into an attacker\'s eyes, dazzling it. Daylight only.',
    effect: { k: 'cone', dmg: 0, status: 'dazzled', dur: 4, half: 0.3 },
    look: { fx: 'mirror', col: 0xfff4c8, col2: 0xffffff },
  }),
];
export const ABILITIES: Record<string, AbilityDef> = Object.fromEntries(ABILITY_LIST.map((a) => [a.id, a]));
export const ABILITY_TAGS: string[] = ABILITY_LIST.map((a) => a.tag);
const BY_TAG: Record<string, AbilityDef> = Object.fromEntries(ABILITY_LIST.map((a) => [a.tag, a]));
export const abilityOfTag = (tag: string | undefined | null): AbilityDef | null => (tag ? BY_TAG[tag] ?? null : null);
export const isAbilityTag = (tag: string) => tag in BY_TAG;

/** the wild species that carry an ability, and the genome slot whose allele carries it (bestiary ids, then the avian
 *  and invertebrate species of src/life/avian and src/life/invert). The first region's species carry the mild ones. */
export const CARRIERS: Record<string, { slot: AbSlot; ab: string }[]> = {
  // first region: mild, defensive only (V9 pacing)
  scaleback: [{ slot: 'head', ab: 'blood_squirt' }],
  woolpuff: [{ slot: 'tail', ab: 'tail_drop' }],
  mossback: [{ slot: 'back', ab: 'dreamspore' }],
  stiltwool: [{ slot: 'hindlimbs', ab: 'quake_drum' }],
  // the gape's eyes squirt blood on a threat as the Scaleback's do (the Gravelmaw and the Tankfrog keep the head)
  gapejaw: [{ slot: 'jaw', ab: 'stomach_oil' }, { slot: 'head', ab: 'blood_squirt' }],
  // further biomes
  gillnewt: [{ slot: 'torso', ab: 'electric' }],
  lancehorn: [{ slot: 'back', ab: 'quill_volley' }],
  reedneck: [{ slot: 'jaw', ab: 'venom_spit' }],
  shellhunter: [{ slot: 'jaw', ab: 'sonic_snap' }],
  ribbon: [{ slot: 'head', ab: 'glow_lure' }],
  fanfin: [{ slot: 'cover', ab: 'chroma_camo' }],
  knuckler: [{ slot: 'rump', ab: 'bombardier' }],
  duskwing: [{ slot: 'torso', ab: 'ink_cloud' }],
  gallowneck: [{ slot: 'head', ab: 'sun_mirror' }],
  spiracle: [{ slot: 'torso', ab: 'autothysis' }],
};
/** register another family's carriers (avian/invert species add theirs at import) */
export function addCarriers(sp: string, list: { slot: AbSlot; ab: string }[]) { CARRIERS[sp] = [...(CARRIERS[sp] ?? []), ...list.filter((x) => ABILITIES[x.ab])]; }
/** the ability a species' allele for a slot carries ('' none): the genome's hook (beasts/genome.ts wildAllele) */
export function carriedOn(sp: string, slot: string): string {
  const c = CARRIERS[sp]?.find((x) => x.slot === slot);
  return c ? ABILITIES[c.ab].tag : '';
}

/** procedural fauna (life/design.ts genes): the markers that bring an ability with them */
const MARKERS: [string, string][] = [
  ['quills', 'quill_volley'], ['electro', 'electric'], ['cryptic', 'chroma_camo'], ['venom', 'venom_spit'], ['aposematic', 'bombardier'],
  ['ink', 'ink_cloud'], ['lure', 'glow_lure'], ['biolum', 'glow_lure'], ['osteoderms', 'blood_squirt'],
];
/** what a design can do: its bestiary species' abilities, any ability genes it carries, and its markers' */
export function abilitiesOfDesign(d: { beast?: string; genes: readonly string[]; splice?: unknown; abilities?: string[] }): string[] {
  // a beast's design carries what its genome shows (beasts/pheno.ts designOf)
  if (Array.isArray(d.abilities)) return d.abilities.filter((x) => ABILITIES[x]);
  const out = new Set<string>();
  if (d.beast) for (const c of CARRIERS[d.beast] ?? []) out.add(c.ab);
  // a spliced body: each region's donor brings what its allele carries there
  const S = d.splice as Record<string, string> | null | undefined;
  if (S) {
    const map: Record<string, AbSlot> = { head: 'head', jaw: 'jaw', torso: 'torso', fore: 'forelimbs', hind: 'hindlimbs', back: 'back', rump: 'rump', tail: 'tail', cover: 'cover' };
    for (const k in map) { const sp = S[k]; if (typeof sp !== 'string') continue; for (const c of CARRIERS[sp] ?? []) if (c.slot === map[k]) out.add(c.ab); }
    // the base species' own carriers apply only where it still gives the region
    if (d.beast) for (const c of CARRIERS[d.beast] ?? []) { const k = Object.keys(map).find((x) => map[x] === c.slot); if (k && typeof S[k] === 'string' && S[k] !== d.beast) out.delete(c.ab); }
  }
  for (const g of d.genes) { const a = BY_TAG[g]; if (a) out.add(a.id); }
  for (const [m, ab] of MARKERS) if (d.genes.includes(m)) out.add(ab);
  return [...out];
}
