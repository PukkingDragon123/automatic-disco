// BEASTS (V9 2.3): the genome. 11 slots, 2 alleles each; the allele with the higher dominance shows (a tie shows the
// first, the one from parent A) and the other stays hidden until a Carrier Test. Breeding takes one random allele per
// slot from each parent; each slot mutates 4% of the time (a heritable drift seed, applied through life/design.ts
// mutate when the body is built). A splice vial in the Splice Rig replaces the allele one parent passes on with the
// vial's, as dominant, at the rig's success odds (74% + 10% in a Gene Lab + 10% per PATH lab node + 10% per vial failed
// since the last took); a failure uses the vial and inheritance runs normally. A rump vial stacks two rumps on the
// target parent's shown ones (two extra at most).
// Pure and deterministic: every random draw comes from the Rand passed in.
import { Rand, clamp, hashi } from '../core/rand';
import { SPECIES_GENES } from './species';
import { carriedOn } from '../life/abilities/defs';

export const SLOTS = ['head', 'jaw', 'torso', 'forelimbs', 'hindlimbs', 'back', 'rump', 'tail', 'cover', 'organ', 'extra'] as const;
export type Slot = (typeof SLOTS)[number];
/** the nine slots that are a body region of some species (organ and extra are grafts) */
export const BODY_SLOTS: Slot[] = ['head', 'jaw', 'torso', 'forelimbs', 'hindlimbs', 'back', 'rump', 'tail', 'cover'];
export const SLOT_NAME: Record<Slot, string> = { head: 'HEAD', jaw: 'JAW', torso: 'TORSO', forelimbs: 'FORELIMBS', hindlimbs: 'HINDLIMBS', back: 'BACK', rump: 'RUMP', tail: 'TAIL', cover: 'COVER', organ: 'ORGAN', extra: 'EXTRA' };
export type OrganKind = 'silk' | 'oil' | 'gizzard' | 'fleece';
export const ORGANS: OrganKind[] = ['silk', 'oil', 'gizzard', 'fleece'];
/** body tags (jobs.ts scores them): what a region is good for */
export type Tag =
  | 'hands' | 'extraArms' | 'gut' | 'extraRump' | 'longLegs' | 'runner' | 'broadBack' | 'horn' | 'claws' | 'shell' | 'plates'
  | 'crushJaw' | 'fangs' | 'keenEyes' | 'bigEars' | 'ears' | 'pillar' | 'wings' | 'leap' | 'grinder' | 'beak' | 'tongue'
  | 'sail' | 'tailFan' | 'balance' | 'shaggy' | 'wool' | 'slime' | 'scales'
  | OrganKind;

export interface Allele {
  /** donor species (a bestiary id): the region grows as this species has it */
  sp: string;
  /** organ: its kind ('' none); extra: 'arms' | 'rump' ('' none) */
  v?: string;
  /** extra: how many (rumps 1..2, arms 1) */
  n?: number;
  /** dominance 0..1: the higher of the pair shows */
  dom: number;
  /** spliced in (dominant) */
  sp1?: true;
  /** heritable drift: the seed of its mutations (0 none) */
  mut?: number;
  /** a weird-ability gene tag this allele carries (life/abilities: 'ab_blood_squirt' ...; '' none). Unset: the donor
   *  species' own for this slot (abilityTag reads it), so older saves and hand-made alleles carry it too */
  ab?: string;
}
export type Pair = [Allele, Allele];
export interface Genome {
  /** the individual's own seed (its colour and proportion jitter) */
  seed: number;
  slots: Record<Slot, Pair>;
}

export const BREED = {
  /** chance per slot that the inherited allele mutates */
  mutation: 0.04,
  /** splice success: base, in a Gene Lab, per PATH lab node, and per vial that failed since the last one took (the
   *  rig's pity: the pacing round's 55% two-vial pairing, the Dungbull's, 70% after a miss, 85% after two) */
  splice: 0.74, geneLab: 0.1, perLabNode: 0.1, pity: 0.1,
  /** the most extra rumps a body carries */
  maxRumps: 2,
  /** extra rumps a rump vial adds to the target's shown ones (two: the Dungbull's three butts in one generation) */
  rumpStep: 2,
};

// ------------------------------------------------------------------------------------------------ alleles
/** an allele's category: what the forecast and the lineage tell apart (the donor, or the graft and its count) */
export function alleleKey(slot: Slot, a: Allele): string {
  if (slot === 'organ') return a.v || 'none';
  if (slot === 'extra') return a.v ? `${a.v}${a.n ?? 1}` : 'none';
  return a.sp;
}
/** the allele that shows */
export const shown = (p: Pair): Allele => (p[1].dom > p[0].dom ? p[1] : p[0]);
export const hidden = (p: Pair): Allele => (p[1].dom > p[0].dom ? p[0] : p[1]);
export function expressed(g: Genome): Record<Slot, Allele> {
  const o = {} as Record<Slot, Allele>;
  for (const s of SLOTS) o[s] = shown(g.slots[s]);
  return o;
}
/** extra rumps and extra arms a shown extra allele grows */
export const rumpsOf = (a: Allele) => (a.v === 'rump' ? clamp(a.n ?? 1, 1, BREED.maxRumps) : 0);
export const armsOf = (a: Allele) => (a.v === 'arms' ? 1 : 0);

/** a wild allele of a species for a slot: its dominance scattered round the species' centre */
export function wildAllele(sp: string, slot: Slot, r: Rand): Allele {
  const G = SPECIES_GENES[sp];
  if (!G) throw new Error('beasts: no species ' + sp);
  if (slot === 'organ') return G.organ ? { sp, v: G.organ, dom: round3(0.5 + r.next() * 0.3) } : { sp, v: '', dom: round3(0.08 + r.next() * 0.14) };
  if (slot === 'extra') return G.extra ? { sp, v: G.extra, n: 1, dom: round3(0.5 + r.next() * 0.3) } : { sp, v: '', dom: round3(0.08 + r.next() * 0.14) };
  return { sp, dom: round3(clamp((G.dom?.[slot] ?? 0.5) + (r.next() - 0.5) * 0.5, 0.05, 0.95)), ...abOf(sp, slot) };
}
/** fauna: the ability gene a species' allele carries on a slot (life/abilities CARRIERS) */
const abOf = (sp: string, slot: Slot): { ab?: string } => { const t = carriedOn(sp, slot); return t ? { ab: t } : {}; };
/** the ability gene tag an allele carries ('' none): its own `ab`, else its donor species' for that slot */
export const abilityTag = (slot: Slot, a: Allele): string => a.ab ?? carriedOn(a.sp, slot);
const round3 = (v: number) => Math.round(v * 1000) / 1000;
/** a wild individual of a species: homozygous for its species, alleles of varied dominance */
export function wildGenome(sp: string, seed: number): Genome {
  const r = new Rand(hashi(seed, 0x9e1))
  const slots = {} as Record<Slot, Pair>;
  for (const s of SLOTS) slots[s] = [wildAllele(sp, s, r), wildAllele(sp, s, r)];
  return { seed: seed >>> 0, slots };
}
export const cloneGenome = (g: Genome): Genome => ({ seed: g.seed, slots: Object.fromEntries(SLOTS.map((s) => [s, [{ ...g.slots[s][0] }, { ...g.slots[s][1] }]])) as Record<Slot, Pair> });

// ------------------------------------------------------------------------------------------------ splicing
/** a gene vial: one slot's allele sequenced from a tissue sample of a species */
export interface Vial { slot: Slot; sp: string; v?: string; n?: number; /** the ability gene it carries (fauna) */ ab?: string }
/** the vial the Sequencer makes from a sample for a slot (null: that species has nothing for it, e.g. no organ). An
 *  extra-slot vial is the species' extra limb pair if it has one, else a copy of its rump. */
export function makeVial(sp: string, slot: Slot): Vial | null {
  const G = SPECIES_GENES[sp]; if (!G) return null;
  if (slot === 'organ') return G.organ ? { slot, sp, v: G.organ, ...abOf(sp, slot) } : null;
  if (slot === 'extra') return G.extra === 'arms' ? { slot, sp, v: 'arms', n: 1 } : { slot, sp, v: 'rump', n: 1 };
  return { slot, sp, ...abOf(sp, slot) };
}
export interface SpliceOpts {
  /** vials in the rig (one per slot; the rig's slot count is the game's limit) */
  vials?: Vial[];
  /** which parent's passed-on allele the vials replace (default 'a') */
  target?: 'a' | 'b';
  /** in a Gene Lab; PATH lab nodes researched; vials that failed since the last splice took (the rig's pity) */
  geneLab?: boolean; labNodes?: number; pity?: number;
}
export const spliceOdds = (o: SpliceOpts = {}) => clamp(BREED.splice + (o.geneLab ? BREED.geneLab : 0) + (o.labNodes ?? 0) * BREED.perLabNode + (o.pity ?? 0) * BREED.pity, 0, 1);
/** the allele a vial puts in, stacked on the target parent where it stacks (rumps) */
export function vialAllele(v: Vial, target: Genome): Allele {
  const a: Allele = { sp: v.sp, dom: 1, sp1: true };
  if (v.ab) a.ab = v.ab;
  if (v.slot === 'organ') a.v = v.v ?? '';
  if (v.slot === 'extra') {
    a.v = v.v ?? 'rump';
    a.n = a.v === 'rump' ? Math.min(BREED.maxRumps, rumpsOf(shown(target.slots.extra)) + BREED.rumpStep) : 1;
  }
  return a;
}

// ------------------------------------------------------------------------------------------------ breeding
export interface BirthLog { spliced: Slot[]; failed: Slot[]; mutated: Slot[] }
/** one offspring genome: an allele from each parent per slot (A's first), the splice, the mutations */
export function breed(A: Genome, B: Genome, r: Rand, o: SpliceOpts = {}, log?: BirthLog): Genome {
  const odds = spliceOdds(o), tgt = o.target ?? 'a';
  const slots = {} as Record<Slot, Pair>;
  for (const s of SLOTS) {
    let a: Allele = { ...A.slots[s][r.next() < 0.5 ? 0 : 1] };
    let b: Allele = { ...B.slots[s][r.next() < 0.5 ? 0 : 1] };
    const vial = o.vials?.find((v) => v.slot === s);
    if (vial) {
      if (r.next() < odds) {
        const na = vialAllele(vial, tgt === 'a' ? A : B);
        if (tgt === 'a') a = na; else b = na;
        log?.spliced.push(s);
      } else log?.failed.push(s);
    }
    // a mutation drifts one of the two inherited alleles (its seed accumulates; its category stays)
    if (r.next() < BREED.mutation) {
      const which = r.next() < 0.5 ? a : b, m = hashi(which.mut ?? 0, Math.floor(r.next() * 4294967296), SLOTS.indexOf(s) + 1);
      which.mut = m || 1;
      log?.mutated.push(s);
    }
    slots[s] = [a, b];
  }
  return { seed: hashi(A.seed, B.seed, Math.floor(r.next() * 4294967296)), slots };
}

/** per-slot odds of what will show (exact): [category, probability, the allele] sorted most likely first */
export interface SlotOdds { slot: Slot; out: { key: string; p: number; allele: Allele }[]; mutation: number; spliceP: number }
export function slotOdds(A: Genome, B: Genome, o: SpliceOpts = {}): SlotOdds[] {
  const odds = spliceOdds(o), tgt = o.target ?? 'a';
  return SLOTS.map((s) => {
    const vial = o.vials?.find((v) => v.slot === s);
    const fromA: [Allele, number][] = A.slots[s].map((x) => [x, 0.5]), fromB: [Allele, number][] = B.slots[s].map((x) => [x, 0.5]);
    if (vial) {
      const side = tgt === 'a' ? fromA : fromB, na = vialAllele(vial, tgt === 'a' ? A : B);
      for (const e of side) e[1] *= 1 - odds;
      side.push([na, odds]);
    }
    const acc = new Map<string, { p: number; allele: Allele }>();
    for (const [a, pa] of fromA) for (const [b, pb] of fromB) {
      if (pa * pb <= 0) continue;
      const w = b.dom > a.dom ? b : a, k = alleleKey(s, w), e = acc.get(k);
      if (e) e.p += pa * pb; else acc.set(k, { p: pa * pb, allele: w });
    }
    const out = [...acc.entries()].map(([key, e]) => ({ key, p: e.p, allele: e.allele })).sort((x, y) => y.p - x.p || (x.key < y.key ? 1 : -1));
    return { slot: s, out, mutation: BREED.mutation, spliceP: vial ? odds : 0 };
  });
}
