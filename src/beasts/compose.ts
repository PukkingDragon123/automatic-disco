// BEASTS: the sculpt recipe of a bred or spliced beast, composed region by region from its donor species' own recipes
// (life/species): the skull, eyes, ears and nose from the head's donor; teeth, tongue and throat from the jaw's; the
// chest-to-waist sections and neck from the torso's; the hips from the rump's; the tail from the tail's; each leg
// pair from its donor; the back's armour or sail from the back's; the coat (colours, pattern, fur or scales, socks,
// long hair) from the cover's. An extra limb pair is the arms donor's middle legs (the design's plan is hexapodV);
// extra rumps and every spliced region's stapled scar seam are anatomy parts (vparts 'rumps', 'graftRing'). Every donor
// recipe is run against the composed design and rig, so all parts land on this body. Called by life/species
// recipeFor for any design with a SpliceForm (worker-safe: no DOM).
import type { Design } from '../life/design';
import type { Rig } from '../life/morph';
import type { VertSpec } from '../life/anatomy/vertebrate';
import type { VPart } from '../life/anatomy/vparts';

type Recipe = (d: Design, rig: Rig) => VertSpec;
type Region = 'head' | 'jaw' | 'torso' | 'fore' | 'back' | 'tail' | 'cover' | 'extra';

/** which region of the body a sculpt part belongs to */
function regionOf(p: VPart): Region {
  switch (p.k) {
    case 'horn': case 'ramHorns': case 'antlers': case 'skullCrest': case 'helm': case 'brow': case 'headFans': case 'gills': case 'noseleaf': case 'frill': case 'eyeRows': return 'head';
    case 'beak': case 'tusks': case 'barbels': case 'wattle': return 'jaw';
    case 'carapace': case 'plates': case 'shell': case 'sail': case 'quills': return 'back';
    case 'crest': return p.kind === 'bristle' ? 'cover' : 'back';
    case 'spiracles': return 'torso';
    case 'tailFin': case 'tailFan': case 'club': case 'tuft': return 'tail';
    case 'shag': case 'mane': case 'feathering': case 'fleece': case 'warts': return 'cover';
    case 'wings': case 'arms': return 'fore';
    default: return 'extra';
  }
}

export function composeRecipe(d: Design, rig: Rig, species: Record<string, Recipe>): VertSpec {
  const S = d.splice!;
  const memo = new Map<string, VertSpec>();
  const R = (sp: string): VertSpec => {
    let v = memo.get(sp);
    if (!v) { const f = species[sp]; if (!f) throw new Error('compose: no recipe for ' + sp); v = f(d, rig); memo.set(sp, v); }
    return v;
  };
  const H = R(S.head), J = R(S.jaw), T = R(S.torso), Rp = R(S.rump), Tl = R(S.tail), C = R(S.cover);
  const prof = T.trunk.prof ?? ['shoulder', 'barrel', 'sag', 'hips'];
  const trunk: VertSpec['trunk'] = {
    chest: T.trunk.chest, barrel: T.trunk.barrel, waist: T.trunk.waist, hips: Rp.trunk.hips,
    prof: [prof[0], prof[1], prof[2], Rp.trunk.prof?.[3] ?? 'hips'],
    neck: T.trunk.neck, hump: T.trunk.hump, tail: Tl.trunk.tail,
  };
  const head: VertSpec['head'] = { ...H.head, teeth: J.head.teeth, tongue: J.head.tongue, throat: J.head.throat };
  // the six-limbed plan without a spliced pair (a Spiracle torso with a four-limbed extra) has no middle legs
  const armsSpec = S.arms ? (R(S.arms).legs.mid ?? R(S.arms).legs.fore) : undefined;
  const legs: VertSpec['legs'] = { fore: R(S.fore).legs.fore, hind: R(S.hind).legs.hind, mid: armsSpec };
  const parts: VPart[] = [];
  const take = (sp: string, reg: Region) => { for (const p of R(sp).parts) if (regionOf(p) === reg) parts.push(p); };
  take(S.head, 'head'); take(S.jaw, 'jaw'); take(S.torso, 'torso'); take(S.back, 'back'); take(S.tail, 'tail'); take(S.cover, 'cover'); take(S.fore, 'fore');
  if (S.rumps) parts.push({ k: 'rumps', n: S.rumps });
  if (S.arms && S.grafts?.includes('extra')) parts.push({ k: 'graftRing', at: 'mid' });
  // every spliced region shows where it was stapled on (V9 art bible): a head or a torso at the nape, a torso or a
  // rump round the waist, a tail at its root, a leg pair at the leg roots, a jaw round the muzzle, a back by two
  // seams down either side of the spine, an organ by the incision it went in by (a cover grafts with no seam)
  const G = new Set(S.grafts ?? []), seams = new Set<'nape' | 'hips' | 'tail' | 'fore' | 'hind' | 'muzzle' | 'back' | 'organ'>();
  if (G.has('head') || G.has('torso')) seams.add('nape');
  if (G.has('torso') || G.has('rump')) seams.add('hips');
  if (G.has('tail')) seams.add('tail');
  if (G.has('forelimbs')) seams.add('fore');
  if (G.has('hindlimbs')) seams.add('hind');
  if (G.has('jaw')) seams.add('muzzle');
  if (G.has('back')) seams.add('back');
  if (G.has('organ')) seams.add('organ');
  for (const at of seams) parts.push({ k: 'graftRing', at });
  // the coat is the cover donor's; its claws and horn colours follow the limbs' and head's donors
  const coat: VertSpec['coat'] = { ...C.coat, claw: R(S.fore).coat.claw ?? C.coat.claw, horn: H.coat.horn ?? C.coat.horn };
  return { trunk, head, legs, coat, parts, page: Math.max(H.page ?? 0, T.page ?? 0, C.page ?? 0) || undefined };
}
