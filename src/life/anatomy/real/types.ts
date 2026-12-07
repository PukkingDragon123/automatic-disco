// THE CREATURE STANDARD (v9 realistic beasts). Every vertebrate species is ONE topology fitted onto that species'
// anatomy in Blender (tools/blender/creatures: sdf.py anatomy masses, topo.py the shared template, fit.py, make.py),
// exported to public/models/v9/creatures/<species>.glb with its skeleton listed in creatures.gen.ts. Teammates build on
// these names; keep them stable.
//
// SKELETON (bone names; identity rest rotations, bones at joints, +z forward, +y up, +x the animal's left):
//   hips (root) ─ tail0 ─ tail1 ─ tail2 ─ tail3
//        └ chest ─ ribs (leaf: breathing)
//               └ neck0 ─ neck1 ─ head ─ jaw, lid-1/lid1 (upper lids), eye-1/eye1 ─ pupil-1/pupil1, ear-1/ear1
//   legs: leg<pair><side> (shoulder / hip) ─ ..b (elbow / stifle) ─ ..c (carpus / hock) ─ foot<pair><side> (fetlock or
//   ankle). pair 0 fore, 1 hind (2 hind when a mid pair exists: 0 fore, 1 mid, 2 hind); side -1 right, 1 left.
//   Fore and mid legs hang off chest, hind legs off hips. LegDef.rest holds each segment's rest frame (the Animator
//   aims from it, so legs keep their real bent rest pose) and LegDef.footY the fetlock's height over the ground.
// TEMPLATE REGIONS (per vertex, attribute _REG): tail 1, rump 2, torso 3, neck 4, head 5, jaw 6, fore 7, mid 8, hind 9,
//   mouth 10, eye 11, back 12 (shells, scales, crests), spare 13 (the spare rump). A splice takes each region's vertices from its donor species (same topology), re-posed on the
//   host skeleton and blended over the seam rings (composer: model.ts composeSplice).
// SOCKETS (named attachment points, creature space at rest + the bone they ride on; socketOf(model, name)):
//   eyeL, eyeR (the cornea front: blood jets, glints), mouth (between the lips), tailTip, back (the top of the spine
//   over the withers), plus head, chest, hips, mid (the +x mid socket: where a splice grows its extra arm pair). Attach with bone.add(obj) at the socket's bone-local offset.
// HOOKS per instance (CreatureFx on mesh.userData.fx, model.ts):
//   fx.flare.value  0..1  the display morph (fleece and crests rise, frills and dewlaps spread: morph target 0)
//   fx.glow.value   0..   the emissive pattern's intensity (bioluminescent markings painted per species; 0 off,
//                         ~0.35 a night glow, 1.5+ a display pulse)
// CYBORG WORKERS: a design's fitted parts (Design.fit) are fitted from the model's own geometry and appended to it,
//   rigid on these bones (cyber.ts). FAR LOD: model.far draws the same vertices through a 2x2-coarsened index (lod.ts,
//   the shared map template.gen.ts from make.py --template), switched by makeInstance below 40 px on screen.
// PAINT (the .glb's texture is a zone/tone map, colourised per design by paint.ts): R = zone | glow level << 5,
//   G = 128 + 16 * tone (palette steps), B = coat pattern bits (stripes, spots, bands, mottled, saddle, rings,
//   flankSpots, shoulderStripes). Zones: see ZONE below.

export type V3 = [number, number, number];

export interface CreatureLeg {
  side: 1 | -1; pair: number; kind: 'fore' | 'hind';
  bones: number[]; lens: number[]; foot: [number, number]; footY: number; tarsus: V3;
  pole: V3 | null;
  /** per segment (upper, lower, cannon): the inverse rest frame as a quaternion (x, y, z, w) */
  rest: [number, number, number, number][];
}

export interface CreatureRec {
  file: string; bytes: number; tris: number;
  bones: { name: string; parent: number; pos: V3 }[];
  legs: CreatureLeg[];
  length: number; height: number; width: number; rideH: number;
  eye: { r: number; pupil: string };
  lid: { amp: number };
  /** colours of the zones the design does not set: zone name -> [ramp, step] */
  zones: Record<string, [string, number]>;
  sockets?: Record<string, { bone: string; pos: V3 }>;
  /** optional parts (a wild base species' gene-driven antlers, horns, tusks, mane, sail, frill, club; vertex attribute
   *  _OPT = index + 1): drawn for designs carrying any of `genes` and none of `none`; `of` > 1 splits those designs
   *  into seeded variants (this is variant `v`); each design grows its copy by a seeded factor in `scale` about `at` */
  opts?: { id: string; genes: string[]; none?: string[]; v?: number; of?: number; scale?: [number, number]; at: V3 }[];
  /** a bat's hand-wings (bones wing, wingb, wingc per side): the rest pose is the spread wing; `fold` the local
   *  rotations (x, y, z, w) of shoulder, elbow and wrist that fold it along the flank */
  wingFold?: Record<string, [number, number, number, number]>;
  /** the folded wing's finger spars drawn in to this fraction of their length (the phalanges closing on the hand) */
  wingFoldScale?: Record<string, number>;
  /** a titan's grove seats (titans/index.ts GroveSeat, bone by name) */
  grove?: { bone: string; pos: V3; up: V3; size: number; kind: 'tree' | 'young' | 'sapling' | 'fern' }[];
  /** a titan modelled at a workable size: its species' design is this many times larger than the model */
  scale?: number;
}

/** the painted zones (paint.py ZONES) */
export const ZONE = {
  none: 0, base: 1, belly: 2, pattern: 3, accent: 4, skin: 5, keratin: 6, iris: 7, pupil: 8, sclera: 9, mouth: 10,
  teeth: 11, inner: 12, nose: 13, rim: 14, pad: 15, scar: 16, horn: 17, dark: 18,
} as const;
export const PATTERN_BITS = ['stripes', 'spots', 'bands', 'mottled', 'saddle', 'rings', 'flankSpots', 'shoulderStripes'] as const;
export const REGION = { tail: 1, rump: 2, torso: 3, neck: 4, head: 5, jaw: 6, fore: 7, mid: 8, hind: 9, mouth: 10, eye: 11 } as const;
export type SocketName = 'eyeL' | 'eyeR' | 'mouth' | 'tailTip' | 'back' | 'head' | 'chest' | 'hips' | 'mid';
