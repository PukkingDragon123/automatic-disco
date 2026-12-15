// EXTANT genomes (DESIGN.md 9): a flat record the BodyFactory reads. Numeric traits are 0..1 with 0.5 the species
// baseline; part genes 0..1 size the readable parts (0 = absent); the body slots name the donor species of each region
// (src/beasts/genome.ts BODY_SLOTS: a hybrid mixes them). Inheritance blends with mutation (src/beasts BREED rate).
import { BODY_SLOTS, BREED } from '../../beasts/genome';
import { Rand, clamp01 } from '../../core/rand';
import { SPECIES, type Part } from './species';

export type Genome = Record<string, number | string>;
export const TRAITS = ['size', 'speed', 'armour', 'bite', 'fertility', 'diet', 'heat', 'cold', 'immune', 'social', 'senses', 'stamina', 'metab', 'brood'] as const;
export type Trait = (typeof TRAITS)[number];
export const PARTS: Part[] = ['crest', 'sickle', 'feathers', 'horns', 'plates', 'club', 'frill', 'membranes', 'sail', 'tusks', 'jaws'];
export const TRAIT_NAME: Record<Trait, string> = {
  size: 'Body size', speed: 'Speed', armour: 'Armour', bite: 'Bite', fertility: 'Fertility', diet: 'Diet breadth', heat: 'Heat tolerance',
  cold: 'Cold tolerance', immune: 'Immunity', social: 'Sociality', senses: 'Senses', stamina: 'Stamina', metab: 'Metabolism', brood: 'Brood care',
};

export const tr = (g: Genome, k: string, d = 0.5) => { const v = g[k]; return typeof v === 'number' ? v : d; };
/** a trait as a multiplier around 1: lo at 0, 1 at 0.5, hi at 1 */
export const tk = (g: Genome, k: Trait, lo = 0.8, hi = 1.2) => { const v = tr(g, k); return v < 0.5 ? lo + (1 - lo) * v * 2 : 1 + (hi - 1) * (v - 0.5) * 2; };

export function baseGenome(sp: string, seed: number): Genome {
  const r = new Rand(seed), d = SPECIES[sp];
  const g: Genome = { sp, seed, gen: 1, line: seed };
  for (const t of TRAITS) g[t] = clamp01(0.5 + r.gauss() * 0.05);
  for (const p of PARTS) g['part_' + p] = d.parts.includes(p) ? clamp01(0.6 + r.gauss() * 0.08) : 0;
  for (const s of BODY_SLOTS) g['slot_' + s] = sp;
  return g;
}

/** a child of A and B: traits blend (mid-parent ± noise), parts and slots come from either parent, mutation now and then */
export function inherit(A: Genome, B: Genome, r: Rand): Genome {
  const g: Genome = { sp: A.sp, seed: Math.floor(r.next() * 1e9), gen: Math.max(Number(A.gen) || 1, Number(B.gen) || 1) + 1, line: A.line ?? A.seed };
  if (A.sp !== B.sp) g.hybrid = `${A.sp}×${B.sp}`; else if (A.hybrid || B.hybrid) g.hybrid = (A.hybrid || B.hybrid) as string;
  const mut = () => (r.chance(BREED.mutation * 3) ? r.gauss() * 0.12 : r.gauss() * 0.03);
  for (const t of TRAITS) g[t] = clamp01((tr(A, t) + tr(B, t)) / 2 + mut());
  for (const p of PARTS) {
    const a = tr(A, 'part_' + p, 0), b = tr(B, 'part_' + p, 0);
    let v = r.chance(0.5) ? a : b;
    if (a > 0 && b > 0) v = (a + b) / 2;
    g['part_' + p] = clamp01(v > 0 ? v + mut() : r.chance(BREED.mutation * 0.5) && (a || b) ? 0.3 : 0);
  }
  for (const s of BODY_SLOTS) g['slot_' + s] = r.chance(0.5) ? A['slot_' + s] : B['slot_' + s];
  return g;
}

/** genetic distance 0..1+ (trait gap + size ratio + slot mismatch); Infinity across body-plan families */
export function distance(A: Genome, B: Genome): number {
  const a = SPECIES[A.sp as string], b = SPECIES[B.sp as string];
  if (!a || !b) return Infinity;
  if (a.family !== b.family) return Infinity;
  let d = 0;
  for (const t of TRAITS) d += Math.abs(tr(A, t) - tr(B, t));
  d = d / TRAITS.length;
  d += Math.abs(Math.log(a.mass / b.mass)) * 0.08;
  let slots = 0; for (const s of BODY_SLOTS) if (A['slot_' + s] !== B['slot_' + s]) slots++;
  return d + (a.id === b.id ? 0 : 0.12) + slots / BODY_SLOTS.length * 0.1;
}
export const CROSS_MAX = 0.35;

/** the mean genome of a group (CENTURY's starting traits) */
export function meanGenome(gs: Genome[]): Genome {
  const g: Genome = { ...gs[0] };
  for (const t of TRAITS) g[t] = gs.reduce((s, x) => s + tr(x, t), 0) / gs.length;
  for (const p of PARTS) g['part_' + p] = gs.reduce((s, x) => s + tr(x, 'part_' + p, 0), 0) / gs.length;
  return g;
}

/** genetic diversity 0..1 of a group: founders and hybrids raise it, sibling clutches lower it */
export function diversity(gs: Genome[]): number {
  if (gs.length < 2) return 0.1;
  let d = 0, n = 0;
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
    let s = 0; for (const t of TRAITS) s += Math.abs(tr(gs[i], t) - tr(gs[j], t));
    d += s / TRAITS.length + (gs[i].seed !== gs[j].seed ? 0.02 : 0) + (gs[i].hybrid || gs[j].hybrid ? 0.04 : 0); n++;
  }
  const lineages = new Set(gs.map((g) => String(g.line ?? g.seed))).size;
  return clamp01((d / n) * 6 + Math.min(1, lineages / 8) * 0.5);
}
