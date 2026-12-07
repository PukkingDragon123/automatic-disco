// What a splice takes from a bird or an invertebrate (fauna): their genes as the gene lab's vials (beasts/genome.ts
// Vial). Birds and bugs are not beasts, so each gene is sequenced onto the bestiary donor that grows that part the
// same way (a wing on a duskwing's forelimbs, a carapace on a scaleback's plated back, silk in a ribbon's gland, venom
// on a reedneck's jaw), carrying the weird-ability gene where the trait is one (venom -> ab_venom_spit, ink ->
// ab_ink_cloud, a lantern -> ab_glow_lure, chromatophores -> ab_chroma_camo).
//
//   FAUNA_GENES[gene] -> { vial, name }
//   vialsOf(specimen) -> Vial[]          (a captured bird's or bug's genes as vials)
//   specimenOf(kind, species, name, genes, male)
import type { Vial } from '../../beasts/genome';

export interface Specimen { kind: 'bird' | 'bug'; species: string; name: string; genes: string[]; male: boolean }
export const FAUNA_GENES: Record<string, { vial: Vial; name: string }> = {
  wings: { name: 'Wings', vial: { slot: 'forelimbs', sp: 'duskwing' } },
  plumes: { name: 'Display plumes', vial: { slot: 'back', sp: 'fanfin' } },
  keenEyes: { name: 'Keen eyes', vial: { slot: 'head', sp: 'shellhunter', ab: '' } },
  carapace: { name: 'Carapace', vial: { slot: 'back', sp: 'scaleback' } },
  mandibles: { name: 'Mandibles', vial: { slot: 'jaw', sp: 'shellhunter', ab: 'ab_sonic_snap' } },
  horn: { name: 'Horn', vial: { slot: 'head', sp: 'lancehorn' } },
  pincers: { name: 'Pincers', vial: { slot: 'forelimbs', sp: 'lancehorn' } },
  silk: { name: 'Silk gland', vial: { slot: 'organ', sp: 'ribbon', v: 'silk' } },
  venom: { name: 'Venom', vial: { slot: 'jaw', sp: 'reedneck', ab: 'ab_venom_spit' } },
  glow: { name: 'Lantern', vial: { slot: 'head', sp: 'ribbon', ab: 'ab_glow_lure' } },
  ink: { name: 'Ink sac', vial: { slot: 'torso', sp: 'duskwing', ab: 'ab_ink_cloud' } },
  chroma: { name: 'Chromatophores', vial: { slot: 'cover', sp: 'fanfin', ab: 'ab_chroma_camo' } },
};
/** the vials a specimen's genes make (one per gene the gene lab knows) */
export function vialsOf(s: { genes: string[] }): Vial[] {
  const out: Vial[] = [];
  for (const g of s.genes) {
    const f = FAUNA_GENES[g];
    if (!f) continue;
    const v: Vial = { ...f.vial };
    if (!v.ab) delete v.ab;
    out.push(v);
  }
  return out;
}
export const specimenOf = (kind: Specimen['kind'], species: string, name: string, genes: string[], male: boolean): Specimen => ({ kind, species, name, genes: [...genes], male });
