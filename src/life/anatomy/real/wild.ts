// Wild designs on the creature standard (types.ts). The procedural kinds of design.ts (grazers, boars, elk, rams,
// tanks, tortoises, bears, sailbacks, stalkers, monitors, frillnecks, apexes, lions, frogs, newts) each take a
// realistic base species built in Blender (tools/blender/creatures/species/<base>.py) by plan and signature genes. A
// base's gene-driven structures (antlers, palmate antlers, horns, ram's horns, tusks, a mane, a sail, a frill, a crest,
// a tail club, a dewlap) are its optional parts (CreatureRec.opts), drawn only for designs carrying the gene, in
// seeded variants and sizes; the design's sliders re-proportion the base (model.ts poseOf) and its colours paint it.
import type { Design } from '../../design';
import type { Plan, Lineage } from '../../genes';
import { CREATURES } from './creatures.gen';

export interface WildBase {
  plan: Plan; lineage: Lineage; genes: string[];
  /** the proportions the base was built at (the design's own sliders re-proportion it against these) */
  sliders: { size: number; len: number; girth: number; legLen: number; legThick: number; neck: number; head: number; tail: number };
}

const Q = (size: number, len: number, girth: number, legLen: number, legThick: number, neck: number, head: number, tail: number) => ({ size, len, girth, legLen, legThick, neck, head, tail });
const quad = (genes: string[], s: WildBase['sliders'], plan: Plan = 'quadruped'): WildBase => ({ plan, lineage: 'vertebrate', genes, sliders: s });

/** the built bases and the proportions each was modelled at */
export const WILD: Record<string, WildBase> = {
  cervid: quad(['vert_quadruped', 'leg_hooved'], Q(0.36, 0.5, 0.5, 0.62, 0.5, 0.55, 0.6, 0.15)),
  cervid6: quad(['vert_hexapod', 'leg_hooved'], Q(0.36, 0.5, 0.5, 0.62, 0.5, 0.55, 0.6, 0.15), 'hexapodV'),
  suid: quad(['vert_quadruped', 'leg_hooved', 'tusks'], Q(0.31, 0.5, 0.78, 0.35, 0.6, 0.15, 0.72, 0.22)),
  ursid: quad(['vert_quadruped', 'leg_plantigrade', 'hump'], Q(0.53, 0.6, 0.74, 0.39, 0.64, 0.25, 0.61, 0.06)),
  felid: quad(['vert_quadruped', 'leg_padded', 'carnassials'], Q(0.6, 0.5, 0.65, 0.4, 0.68, 0.3, 0.65, 0.68)),
  varanid: quad(['vert_quadruped', 'leg_sprawl'], Q(0.4, 0.75, 0.55, 0.45, 0.6, 0.55, 0.45, 0.8)),
  testudo: quad(['vert_quadruped', 'leg_pillar', 'shell_scute'], Q(0.45, 0.5, 0.82, 0.25, 0.62, 0.48, 0.45, 0.07)),
  ankylo: quad(['vert_quadruped', 'leg_pillar', 'osteoderms'], Q(0.65, 0.5, 0.6, 0.5, 0.82, 0.4, 0.5, 0.5)),
  ankylo6: quad(['vert_hexapod', 'leg_pillar', 'osteoderms'], Q(0.65, 0.5, 0.6, 0.5, 0.82, 0.4, 0.5, 0.5), 'hexapodV'),
  frog: quad(['vert_quadruped', 'leg_leaping', 'amphib_skin'], Q(0.07, 0.5, 0.78, 0.7, 0.58, 0, 0.65, 0)),
  newt: quad(['vert_quadruped', 'leg_sprawl', 'amphib_skin'], Q(0.1, 0.75, 0.42, 0.45, 0.48, 0.1, 0.48, 0.8)),
  theropod: quad(['vert_biped', 'leg_cursorial'], Q(0.4, 0.5, 0.5, 0.55, 0.55, 0.5, 0.6, 0.6), 'biped'),
};

/** the base species a wild (procedural) design is built on, or null (no built base: it keeps its procedural model) */
export function wildBase(d: Design): string | null {
  if (d.beast || d.splice || d.lineage !== 'vertebrate') return null;
  const g = (x: string) => d.genes.includes(x);
  const six = d.plan === 'hexapodV';
  let b: string;
  if (d.plan === 'biped') b = 'theropod';
  else if (d.plan !== 'quadruped' && !six) return null;
  else if (g('shell_scute')) b = 'testudo';
  else if (g('osteoderms')) b = 'ankylo';
  else if (g('leg_plantigrade')) b = 'ursid';
  else if (g('amphib_skin')) b = g('leg_leaping') ? 'frog' : 'newt';
  else if (g('leg_sprawl') || g('sail')) b = 'varanid';
  else if (g('tusks')) b = 'suid';
  else if (g('carnassials') || g('mane')) b = 'felid';
  else b = 'cervid';
  if (six) b += '6';
  return CREATURES[b] && WILD[b] ? b : null;
}

// ------------------------------------------------------------------------------------------------ optional parts
const hash = (a: number, b: number) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};

/** which of a species' optional parts a design draws, and the factor each is grown by */
export function optionsOf(d: Design, rec: { opts?: { genes: string[]; none?: string[]; v?: number; of?: number; scale?: [number, number] }[] }): { on: boolean[]; k: number[] } {
  const on: boolean[] = [], k: number[] = [];
  const seed = (d.seed ?? 0) >>> 0, pick = hash(seed, 7);
  (rec.opts ?? []).forEach((o, i) => {
    let show = o.genes.some((x) => d.genes.includes(x)) && !(o.none ?? []).some((x) => d.genes.includes(x));
    if (show && (o.of ?? 1) > 1) show = Math.floor(pick * o.of!) === (o.v ?? 0);
    on.push(show);
    k.push(o.scale ? o.scale[0] + (o.scale[1] - o.scale[0]) * hash(seed, 11 + i) : 1);
  });
  return { on, k };
}
