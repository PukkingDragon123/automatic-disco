// BEASTS: genome -> body. The shown alleles name a donor species per region; the species that gives the most regions
// is the base (its rig proportions and size), the others are grafted on. bodyOf() reads the tags, the base, the
// grafts, temperament, diet and fodder; designOf() writes a life/design.ts Design with the composed genes and a
// SpliceForm, so the existing sculptor (life/creatureMesh buildSpeciesModel) builds the body region by region from
// the donors' own recipes (beasts/compose.ts), extra arm pair and extra rumps included.
import { Rand, hashi, hashStr, clamp } from '../core/rand';
import { beastDesign, BEASTS } from '../life/bestiary';
import { mutate, type Design, type SpliceForm, type Pattern } from '../life/design';
import { RAMPS, type RampName } from '../art/palette';
import { FN_TAG_GENE } from '../life/genesBio';
import { SLOTS, BODY_SLOTS, expressed, rumpsOf, armsOf, abilityTag, type Genome, type Slot, type Tag, type OrganKind, type Allele } from './genome';
import { abilityOfTag } from '../life/abilities/defs';
import { SPECIES_GENES, ORGAN_COMFORT, slotOfGene, speciesName } from './species';

export interface Body {
  /** the base species (most regions; ties go to the torso's donor) */
  base: string;
  /** the donor of each region */
  donors: Record<Slot, string>;
  /** body tags with counts (two long-leg slots count 2) */
  tags: Map<Tag, number>;
  organ: OrganKind | null; rumps: number; arms: number;
  temper: 'docile' | 'volatile' | null;
  diet: 'fodder' | 'meat';
  /** adult fodder (or meat) per minute */
  fodder: number;
  /** comfort trait: added to the expectation */
  comfort: number;
  small: boolean;
  /** slots whose shown allele was spliced in */
  grafts: Slot[];
  /** slots whose shown allele carries a mutation */
  mutated: Slot[];
  /** weird abilities its shown alleles carry (life/abilities ids, e.g. 'blood_squirt') */
  abilities: string[];
}

export function bodyOf(g: Genome): Body {
  const X = expressed(g);
  const donors = {} as Record<Slot, string>;
  for (const s of SLOTS) donors[s] = X[s].sp;
  // the base: the species that gives the most body regions
  const count = new Map<string, number>();
  for (const s of BODY_SLOTS) count.set(donors[s], (count.get(donors[s]) ?? 0) + 1);
  let base = donors.torso, best = count.get(base) ?? 0;
  for (const [sp, n] of count) if (n > best) { base = sp; best = n; }
  const tags = new Map<Tag, number>();
  const tag = (t: Tag, k = 1) => tags.set(t, (tags.get(t) ?? 0) + k);
  for (const s of BODY_SLOTS) for (const t of SPECIES_GENES[donors[s]]?.tags[s] ?? []) tag(t);
  const organ = (X.organ.v || null) as OrganKind | null;
  if (organ) tag(organ);
  const rumps = rumpsOf(X.extra), arms = armsOf(X.extra);
  if (rumps) tag('extraRump', rumps);
  if (arms) tag('extraArms');
  let comfort = 0;
  for (const s of BODY_SLOTS) comfort += SPECIES_GENES[donors[s]]?.comfort?.[s] ?? 0;
  if (organ) comfort += ORGAN_COMFORT[organ] ?? 0;
  const B = SPECIES_GENES[base], J = SPECIES_GENES[donors.jaw];
  // fodder: the base's appetite, each extra rump half a unit more; a gizzard with a crushing jaw eats ore for half
  let fodder = B.fodder + rumps * 0.5;
  if (organ === 'gizzard' && tags.has('crushJaw')) fodder -= 1;
  return {
    base, donors, tags, organ, rumps, arms, temper: SPECIES_GENES[donors.head]?.temper ?? null,
    diet: J?.diet ?? 'fodder', fodder: Math.max(0.5, fodder), comfort, small: !!B.small,
    grafts: SLOTS.filter((s) => X[s].sp1), mutated: SLOTS.filter((s) => (X[s].mut ?? 0) !== 0),
    abilities: [...new Set(SLOTS.map((s) => abilityOfTag(abilityTag(s, X[s]))?.id).filter((x): x is string => !!x))],
  };
}

/** the slider fields a region's mutation drifts (life/design.ts mutate, kept to the region) */
const DRIFT: Partial<Record<Slot, (keyof Design)[]>> = {
  head: ['head', 'neck'], torso: ['size', 'len', 'girth'], forelimbs: ['legLen', 'legThick'], hindlimbs: ['legLen', 'legThick'],
  rump: ['girth'], tail: ['tail'], cover: ['colors', 'patScale'], back: ['patScale'],
};

/** the composition's signature: two genomes with the same one build the same body */
export function bodySig(g: Genome): string {
  const X = expressed(g);
  return SLOTS.map((s) => `${X[s].sp}${X[s].v ? ':' + X[s].v + (X[s].n ?? '') : ''}${X[s].mut ? '~' + X[s].mut : ''}${X[s].sp1 ? '*' : ''}`).join('|');
}

/** the body as a life/design.ts Design. `fit`: cyber parts to build onto it (cy_* ids). `grown` 0..1 scales a juvenile. */
export function designOf(g: Genome, o: { fit?: string[]; grown?: number } = {}): Design {
  const b = bodyOf(g), D = b.donors, X = expressed(g);
  const pure = SLOTS.every((s) => s === 'organ' || s === 'extra' || D[s] === b.base) && !b.rumps && !b.grafts.length && !b.mutated.length
    && (X.organ.v || '') === (SPECIES_GENES[b.base].organ ?? '') && b.arms === (SPECIES_GENES[b.base].extra === 'arms' ? 1 : 0);
  const sig = bodySig(g), seed = pure ? g.seed : hashi(g.seed, hashStr(sig));
  // colours, pattern and cover from the cover's donor; proportions from each region's donor
  const d = beastDesign(b.base, seed), cov = beastDesign(D.cover, seed);
  d.colors = cov.colors; d.pattern = cov.pattern; d.patScale = cov.patScale; d.cover = cov.cover;
  const sl = (sp: string) => BEASTS[sp].sliders;
  const j = (v: number, k: number) => clamp(v + (hashi(seed, k) / 4294967296 - 0.5) * 0.06, 0, 1);
  if (!pure) {
    d.size = j(sl(b.base).size, 1); d.len = j(sl(D.torso).len, 2); d.girth = j((sl(D.torso).girth + sl(D.rump).girth) / 2, 3);
    d.legLen = j((sl(D.forelimbs).legLen + sl(D.hindlimbs).legLen) / 2, 4); d.legThick = j((sl(D.forelimbs).legThick + sl(D.hindlimbs).legThick) / 2, 5);
    d.neck = j(sl(D.head).neck, 6); d.head = j(sl(D.head).head, 7); d.tail = j(sl(D.tail).tail, 8);
  }
  // mutations: each mutated region drifts by its own seed (design.ts mutate, kept to that region's fields)
  for (const s of b.mutated) {
    const f = DRIFT[s]; if (!f) continue;
    const m = mutate(d, new Rand(X[s].mut!), 0.07) as unknown as Record<string, unknown>;
    for (const k of f) (d as unknown as Record<string, unknown>)[k] = m[k];
  }
  // genes: each region's own, the plan from the extra limb pair, the organ and graft genes
  const genes = new Set<string>();
  const plan = b.arms ? 'hexapodV' : 'quadruped';
  genes.add(plan === 'hexapodV' ? 'vert_hexapod' : 'vert_quadruped');
  const legGene = (sp: string) => BEASTS[sp].genes.find((x) => /^leg_/.test(x));
  for (const s of BODY_SLOTS) {
    if (s === 'forelimbs' || s === 'hindlimbs') continue;
    for (const x of BEASTS[D[s]].genes) if (slotOfGene(x) === s) genes.add(x);
  }
  // the gait follows the hind legs; the forelegs add theirs unless it would reshape the whole body (a frog's, a lizard's)
  const hl = legGene(D.hindlimbs), fl = legGene(D.forelimbs);
  if (hl) genes.add(hl);
  if (fl && fl !== hl && fl !== 'leg_leaping' && fl !== 'leg_sprawl' && hl !== 'leg_leaping' && hl !== 'leg_sprawl') genes.add(fl);
  if (BEASTS[D.forelimbs].genes.includes('wing_patagium')) genes.add('wing_patagium');
  if (b.organ) genes.add(FN_TAG_GENE[b.organ]);
  if (b.rumps) genes.add(FN_TAG_GENE['extra-rump']);
  if (b.arms) genes.add(FN_TAG_GENE['extra-arms']);
  if (b.temper === 'docile') genes.add('docility');
  d.genes = [...genes];
  d.plan = plan;
  d.beast = b.base;
  d.name = lineageName(g, b);
  if (!pure) breedCoat(d);
  if (o.fit?.length) d.fit = [...o.fit];
  // fauna: the abilities the genome shows ride on the design (life/abilities reads them; not a sculpting gene)
  (d as Design & { abilities?: string[] }).abilities = [...b.abilities];
  if (o.grown !== undefined && o.grown < 1) d.size = clamp(d.size * (0.45 + 0.55 * o.grown), 0, 1);
  if (!pure) {
    const S: SpliceForm = { head: D.head, jaw: D.jaw, torso: D.torso, fore: D.forelimbs, hind: D.hindlimbs, back: D.back, rump: D.rump, tail: D.tail, cover: D.cover };
    if (b.arms) S.arms = X.extra.sp;
    if (b.rumps) { S.rumps = b.rumps; S.rumpFrom = X.extra.sp; }
    if (b.grafts.length) S.grafts = [...b.grafts];
    d.splice = S;
  }
  return d;
}

// ------------------------------------------------------------------------------------------------ coats
type C = [RampName, number];
/** V9 art bible, lead's review of R1: a domestic breed reads at the RTS camera's distance under the game's sun: a
 *  mid-to-light hide (ramp steps 3-5, never the wild knuckler's near-black fur), a belly and a pattern a clear step
 *  apart so the limbs, rumps and arms separate from the trunk, and its own hue per archetype. Wild species keep their
 *  bestiary coats; a spliced lineage that is not an archetype lifts a dark cover donor's coat to step 3. */
const BREED: Record<string, { base: C; belly: C; pattern: C; accent: C; pat?: Pattern; scale?: number }> = {
  dungbull: { base: ['clay', 4], belly: ['bone', 4], pattern: ['soil', 1], accent: ['moss', 4], pat: 'saddle', scale: 1 },
  fourhand: { base: ['ochre', 5], belly: ['bone', 5], pattern: ['fur', 1], accent: ['teal', 4], pat: 'shoulderStripes', scale: 1 },
  longstride: { base: ['bone', 4], belly: ['snow', 4], pattern: ['rust', 3], accent: ['rust', 4], pat: 'flankSpots', scale: 0.8 },
  burrowsnout: { base: ['sand', 4], belly: ['bone', 4], pattern: ['stone', 1], accent: ['ochre', 5], pat: 'bands', scale: 0.8 },
  puffram: { base: ['snow', 4], belly: ['bone', 5], pattern: ['sand', 2], accent: ['coral', 4], pat: 'plain' },
  loomback: { base: ['teal', 4], belly: ['bone', 4], pattern: ['slate', 1], accent: ['coral', 4], pat: 'bands', scale: 1 },
  tankfrog: { base: ['olive', 4], belly: ['straw', 4], pattern: ['moss', 1], accent: ['brass', 4], pat: 'spots', scale: 0.7 },
  gravelmaw: { base: ['stone', 4], belly: ['bone', 4], pattern: ['basalt', 1], accent: ['ochre', 4], pat: 'mottled', scale: 1 },
  bulwark: { base: ['rust', 4], belly: ['bone', 4], pattern: ['hide', 1], accent: ['brass', 5], pat: 'saddle', scale: 1 },
  snapjack: { base: ['plum', 4], belly: ['bone', 4], pattern: ['ink', 1], accent: ['coral', 4], pat: 'stripes', scale: 0.8 },
};
const T = (c: C) => { const R = RAMPS[c[0]] as readonly number[]; return R[Math.max(0, Math.min(R.length - 1, c[1]))]; };
const lum = (h: number) => (0.2126 * ((h >> 16) & 255) + 0.7152 * ((h >> 8) & 255) + 0.0722 * (h & 255)) / 255;
function breedCoat(d: Design) {
  const k = BREED[(d.name ?? '').toLowerCase()];
  if (k) {
    d.colors = { ...d.colors, base: T(k.base), belly: T(k.belly), pattern: T(k.pattern), accent: T(k.accent) };
    if (k.pat) d.pattern = k.pat;
    if (k.scale) d.patScale = k.scale;
    return;
  }
  // a spliced lineage: a dark coat is lifted to a readable value, its belly a step lighter
  if (lum(d.colors.base) < 0.2) d.colors = { ...d.colors, base: mixHex(d.colors.base, 0xc8a878, 0.45), belly: mixHex(d.colors.belly, 0xe8d8b8, 0.5) };
}
const mixHex = (a: number, b: number, t: number) => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

// ------------------------------------------------------------------------------------------------ lineages
/** a lineage: a new combination of shown regions and grafts (V9: new combinations become lineages) */
export function lineageKey(g: Genome): string {
  const X = expressed(g);
  return SLOTS.map((s) => (s === 'organ' ? X[s].v || '-' : s === 'extra' ? (X[s].v ? X[s].v! + (X[s].n ?? 1) : '-') : X[s].sp)).join('.');
}
/** a lineage's name: an archetype's when it matches one (beasts/archetypes.ts registers them), a species' when pure,
 *  else the base with its most visible graft */
export const NAMED: { match: (g: Genome, b: Body) => string | null }[] = [];
export function lineageName(g: Genome, b = bodyOf(g)): string {
  for (const m of NAMED) { const n = m.match(g, b); if (n) return n; }
  const others = BODY_SLOTS.filter((s) => b.donors[s] !== b.base);
  const extra = b.rumps ? `${b.rumps + 1}-Rump ` : b.arms ? 'Six-Limbed ' : '';
  if (!others.length) return extra + speciesName(b.base);
  // the other donor with the most regions names the cross
  const n = new Map<string, number>(); for (const s of others) n.set(b.donors[s], (n.get(b.donors[s]) ?? 0) + 1);
  const second = [...n.entries()].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0][0];
  return `${extra}${speciesName(b.base)}-${speciesName(second).split(' ')[0]}`;
}
/** what a slot shows, for a beast card: "Mossback", "silk gland", "3 butts" */
export function alleleLabel(slot: Slot, a: Allele): string {
  if (slot === 'organ') return a.v ? `${a.v} ${a.v === 'fleece' ? 'coat' : a.v === 'gizzard' ? '' : 'gland'}`.trim() : 'none';
  if (slot === 'extra') return a.v === 'rump' ? `${rumpsOf(a) + 1} butts` : a.v === 'arms' ? 'extra arms' : '1 butt';
  return speciesName(a.sp);
}
