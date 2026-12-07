// MODELS v9 (art-bio): the bio machines, beast furniture and room props built in Blender
// (tools/blender/models/{bio_,pen_,prop_}*.py -> public/models/v9/*.glb, src/game/V7.md "MODELS v9").
//
// Building kinds listed here are drawn by the factory renderer through GLB_MACHINES (src/factory/glbMachines.ts):
// nothing to do for a consumer but place the building. The loose props (no building: carried, held, stacked) are
// placed with placeProp. Anchors are model-space points (metres, +y up, the model's front is +z):
//
//   PROPS9[id]              -> v9 model name           propGlb(id) -> model name | null
//   placeProp(parent, id, at) -> a holder group, the model added when it arrives (models/glb.ts placeGlb)
//   propAnchor(id, name)    -> [x, y, z] | null         preloadProps(ids?) -> Promise (fetch them early)
//
// Anchors by id: sampler work (where the beast stands) + out (sample rack); sequencer work, in0, out; splice_rig work,
// vials; implant_table beast (the table centre: the beast lies there head +x, the restraint hoops over it), arm, work;
// nest nest (where the mother lies); research_desk work (the reader's stool); trough in0, eat (the beast's muzzle,
// in front, +z); straw_bed bed (on the straw: the beast lies lengthwise along z, head toward +z), head; cage_trap
// bait, in, and the node 'door' (the raised drop door: lower it by ~1.1 m to shut the trap); shearing_post work
// (the beast's spot on the stand, along x), head (its neck in the bail, +x end), out (the wool sack); planterbox plant
// (on the soil: catalog plants a local species there), plant_pot plant (likewise); lead_pole grip (the hand, the origin; the pole runs along +z)
// and noose (the neck loop); fodder_sack grab (the neck of the sack).
import type * as THREE from 'three';
import { glbInfo, loadGlb, placeGlb, preloadGlb, type GlbPlace } from './glb';

/** prop / building id -> v9 model name */
export const PROPS9: Record<string, string> = {
  // bio machines (factory buildings)
  sampler: 'bio_sampler',
  sequencer: 'bio_sequencer',
  splice_rig: 'bio_splice_rig',
  implant_table: 'bio_implant_table',
  nest: 'bio_nest',
  research_desk: 'bio_research_desk',
  // beast furniture (factory buildings; shearing_post until it has a def is a prop)
  trough: 'pen_trough',
  straw_bed: 'pen_straw_bed',
  cage_trap: 'pen_cage_trap',
  shearing_post: 'pen_shearing_post',
  // room props (buildings: a Barn / Clinic / Research Room needs a lamp, a Gene Lab or store a shelf)
  lamp: 'prop_lamp',
  shelf: 'prop_shelf',
  planterbox: 'prop_planter',
  plant_pot: 'prop_pot',
  crate: 'prop_crate',
  // loose props
  lead_pole: 'pen_lead_pole',
  fodder_sack: 'prop_fodder_sack',
  vial_crate: 'prop_crate_vials',
};

/** the building kinds among them (drawn by the factory renderer: src/factory/glbMachines.ts GLB_MACHINES) */
export const PROP_BUILDINGS = ['sampler', 'sequencer', 'splice_rig', 'implant_table', 'nest', 'research_desk', 'trough', 'straw_bed', 'cage_trap',
  'shearing_post', 'lamp', 'shelf', 'planterbox', 'plant_pot', 'crate'] as const;

export const propGlb = (id: string): string | null => PROPS9[id] ?? (Object.values(PROPS9).includes(id) ? id : null);

/** a prop placed under parent now; its model is added when it arrives (holder.userData.ready resolves to it) */
export function placeProp(parent: THREE.Object3D, id: string, at: GlbPlace = {}): THREE.Group | null {
  const name = propGlb(id);
  return name ? placeGlb(parent, name, at) : null;
}

/** a model-space anchor of the prop ('work', 'bed', 'noose'...), or null */
export function propAnchor(id: string, anchor: string): [number, number, number] | null {
  const name = propGlb(id), n = name ? glbInfo(name)?.nodes?.[anchor] : undefined;
  return n ? [n.at[0], n.at[1], n.at[2]] : null;
}

/** fetch the props' models early (all of them by default) */
export function preloadProps(ids: string[] = Object.keys(PROPS9)) {
  return preloadGlb([...new Set(ids.map(propGlb).filter((n): n is string => !!n))]);
}

/** resolves when one prop's model has arrived (null if it failed) */
export const loadProp = (id: string) => { const n = propGlb(id); return n ? loadGlb(n) : Promise.resolve(null); };
