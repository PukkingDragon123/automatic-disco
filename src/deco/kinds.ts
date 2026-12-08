// DECO · the pickable kinds (the wreck's scrap, the gear dropped on the trails): what the claw's salvage gives for each
// and its 32 x 32 icon key (tools/icons: deco:<id>, captured by src/deco/iconcap.html)
import { lpKinds, ph } from './dress';
import { kindBox, type Pick } from './layer';

export const SCRAP = [...lpKinds('scrap', 'scrap', 'hardware'), ...ph('old_tyre', 'rusted_wheel_rim_01', 'can_rusted', 'ammo_box', 'modular_electric_cables', 'lab_power_box', 'old_military_compressor', 'metal_trash_can', 'Barrel_02', 'old_gas_mask', 'lab_drum', 'modular_airduct_rectangular_01', 'lab_gas_tank')];
export const GEAR = [...lpKinds('camp', 'light').filter((k) => !/seeds_/.test(k)), 'lp:canteen', 'lp:rope', 'lp:binoculars', 'lp:compass', 'lp:tarp', ...ph('Lantern_01', 'binoculars', 'plastic_jerrycan', 'small_plastic_torch', 'hatchet', 'can_rusted')];

/** every pickable kind that has a model */
export const PICKABLE = [...new Set([...SCRAP, ...GEAR])].filter((k) => kindBox(k));
/** its icon key: deco:<lp key> or deco:<poly haven id, lower case> */
export const iconKey = (kind: string) => 'deco:' + kind.split(':')[1].toLowerCase();

/** what a pickable piece gives when salvaged (by its kind's name) */
export function pickOf(kind: string): Pick {
  const k = kind.split(':')[1], name = k.replace(/^lab_/, '').replace(/_0\d$/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const item = /sheet|plate|steel|duct|scrap_metal|rim|can_rusted|ammo|trash/.test(k) ? 'iron_plate' : /wir|cable|harness|relay|electronics|fuse|battery|bulb|vacuum/.test(k) ? 'copper_wire'
    : /pipe|chair_leg|sharp_iron|rod|spade|crowbar/.test(k) ? 'iron_rod' : /plank|crate|firewood|twigs|wood/.test(k) ? 'plank' : /tyre|hose|rubber/.test(k) ? 'cable' : 'screw';
  return { name, item, icon: iconKey(kind), n: /duct|tyre|crate|military/.test(k) ? 2 : 1 };
}
