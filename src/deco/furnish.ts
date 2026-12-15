// DECO · player-drawn rooms furnish themselves (V9 rooms: roomsOf(g), room-* events). By the room's type, or the type
// its checklist is about while it is incomplete:
//   workshop (Workshop, Smelthouse)   benches, tool carts and racks along the walls, every top lined with tools, parts
//                                     and tins; drums, crates, jerrycans, tyres, cable on the floor; lamps, posters
//   lab (Gene Lab, Research Room)     steel shelves of jars, vials, samples and notebooks; carts of glassware, a
//                                     microscope, the chalkboard; stools; charts and space prints
//   kitchen (Mess Hall)               tables and shelves of pots, mugs, tins and food; buckets, sacks, a stove
//   barracks (Bunkhouse)              lockers and drawers, bedside tables with lamps, radios and books, kit bags and
//                                     suitcases on the floor, photos and pin-ups on the walls
//   storage (Storeroom)               wall-to-wall racks full of boxes, tins and kits; crates stacked two high
//   pen (Pen, Barn, Breeding Pen)     feed sacks, buckets, watering cans, tools; a shelf of feed tins
//   med (Clinic)                      shelves of medicine, a cart of dressings and glass; the first-aid chart
// Never in a doorway, on the walk from the door to a machine, on a machine's footprint, its work spot or its ports.
// Rebuilt when the room changes (stage, enclosure, machines); demolished rooms lose theirs.
import type { Game } from '../game/game';
import type { Room } from '../rooms/rooms';
import { segments, insideInset, boundsOf, type Seg } from '../rooms/grid';
import { workSpot, glbAnchor } from '../factory/glbMachines';
import { Dresser, lpKinds, ph, pics, type At } from './dress';
import { kindBox, type DecoLayer } from './layer';
import { picSize } from './ph';

export type Style = 'workshop' | 'lab' | 'kitchen' | 'barracks' | 'storage' | 'pen' | 'med' | 'memorial';
const STYLE_OF: Record<string, Style> = {
  workshop: 'workshop', smelthouse: 'workshop', gene_lab: 'lab', research_room: 'lab', messhall: 'kitchen', bunkhouse: 'barracks',
  storeroom: 'storage', breeding_pen: 'pen', barn: 'pen', pen: 'pen', clinic: 'med', memorial: 'memorial',
};
type W = readonly (readonly [string, number])[];
interface Kit { edge?: string[]; stains?: number; rug?: boolean; bulk?: string[]; wall: W; top: string[]; floor: string[]; hang: string[]; lamp: string[]; peg?: string[]; pile?: string[]; conduit?: boolean }
const BENCH_LAMP = ['ph:Lantern_01', 'lp:lantern', 'ph:vintage_oil_lamp', 'lp:signal_lantern'];
const LAMPS = ph('industrial_wall_sconce', 'industrial_caged_sconce', 'lab_wall_lamp');
const KITS: Record<Style, Kit> = {
  workshop: {
    edge: ['lp:feed_sack', 'lp:garbage_bag', 'ph:trashbag', 'ph:lab_toolbox', 'lp:toolbox_item', 'ph:ammo_box', 'ph:modular_electric_cables', 'lp:rubber_hose', 'lp:jumper_cables', 'lp:car_battery', 'ph:plastic_jerrycan', 'ph:can_rusted'], stains: 4, rug: true,
    bulk: [...ph('lab_carton', 'can_rusted', 'cleaner_tin_01', 'lubricant_spray', 'spray_paint_bottles', 'lab_toolbox', 'ammo_box', 'multi_cleaner_5_litre', 'lightbulb_01'), 'lp:toolbox_item', 'lp:tool_roll', 'lp:spray_paint', 'lp:fire_extinguisher', 'lp:empty_jar', 'lp:epoxy_tin', 'lp:car_battery', 'lp:glue', 'lp:duct_tape'],
    peg: lpKinds('tool', 'tool', 'hardware'), pile: lpKinds('scrap', 'scrap', 'hardware'), conduit: true,
    wall: [['ph:wooden_table_02', 3], ['ph:painted_wooden_table', 2], ['ph:lab_tool_cart', 2], ['ph:worn_metal_rack', 2], ['ph:lab_shelves', 2], ['ph:steel_frame_shelves_03', 1], ['ph:lab_tool_chest', 2], ['ph:lab_welder', 1], ['ph:old_drill_press', 1], ['ph:vintage_wooden_drawer_01', 1]],
    top: [...lpKinds('tool', 'tool', 'hardware', 'hardware', 'scrap'), ...ph('Drill_01', 'brass_blowtorch', 'measuring_tape_01', 'screwdrivers_02', 'tongue_groove_pliers', 'can_rusted', 'lubricant_spray', 'spray_paint_bottles', 'lab_toolbox', 'cleaner_tin_01', 'lightbulb_01', 'small_plastic_torch', 'propane_torch', 'pipe_wrench', 'flathead_screwdriver', 'wooden_hammer_01', 'rusted_hacksaw', 'crowbar_01', 'hatchet', 'cassette_player', 'lab_radio'), ...lpKinds('paper', 'light'), 'lp:mug', 'lp:thermos', 'lp:tool_roll', 'lp:toolbox_item'],
    floor: ph('Barrel_01', 'Barrel_02', 'wooden_crate_01', 'plastic_crate_02', 'lab_drum', 'plastic_jerrycan', 'multi_cleaner_5_litre', 'old_tyre', 'rusted_wheel_rim_01', 'modular_electric_cables', 'lab_gas_tank', 'lab_propane', 'old_military_compressor', 'metal_trash_can', 'wooden_bucket_01', 'sledgehammer_01', 'rusted_spade_01', 'plastic_broom', 'tire_pump', 'lab_hand_truck', 'lab_power_box', 'ammo_box', 'wooden_stool_01', 'metal_stool_03'),
    hang: pics('tools', 'safety', 'poster_build_for_the_colony', 'poster_every_plate_counts', 'chart', 'reactor', 'pinup', 'calendar', 'unaa'), lamp: LAMPS,
  },
  lab: {
    edge: ['ph:lab_carton', 'ph:modular_electric_cables', 'lp:wire', 'ph:lab_toolbox', 'ph:trashbag', 'lp:plastic_bag', 'ph:lab_gallon', 'ph:bleach_bottle'], stains: 1, rug: true,
    bulk: [...ph('lab_carton', 'lab_gallon', 'bleach_bottle', 'jug_01', 'lab_plant_small', 'lightbulb_01'), 'lp:empty_jar', 'lp:beaker', 'lp:incubator', 'lp:pickle_jar', 'lp:sample_tissue', 'lp:sample_fluid', 'lp:sample_spores', 'lp:first_aid_kit', 'lp:laptop', 'lp:novel', 'lp:notebook'],
    peg: [...lpKinds('paper'), 'lp:scissors', 'lp:timer'], conduit: true,
    wall: [['ph:lab_shelves', 4], ['ph:wooden_display_shelves_01', 2], ['ph:lab_storage_cart', 2], ['ph:lab_tool_cart', 1], ['ph:small_wooden_table_01', 2], ['ph:painted_wooden_shelves', 2], ['ph:standing_chalkboard_01', 1], ['ph:steel_frame_shelves_03', 1]],
    top: [...lpKinds('lab', 'lab', 'lab', 'med', 'paper'), ...ph('lab_bunsen', 'lab_chem_set', 'lab_microscope_old', 'lab_gallon', 'lab_kettle', 'lab_stationery', 'lab_clipboard', 'jug_01', 'bleach_bottle', 'lab_carton', 'lab_plant_small', 'seeding_tray_01', 'lab_radio')],
    floor: ph('lab_drum', 'lab_gas_tank', 'lab_carton', 'plastic_crate_02', 'metal_trash_can', 'lab_stool_tall', 'lab_stool_low', 'wooden_crate_02', 'modular_electric_cables', 'lab_power_box', 'lab_propane', 'lab_plant_small', 'trashbag'),
    hang: pics('bio', 'nebula', 'chart', 'eye', 'poster_splice_for_strength', 'poster_the_eagle_watches', 'saturn', 'planet', 'earth', 'band'), lamp: LAMPS,
  },
  kitchen: {
    edge: ['lp:feed_sack', 'lp:feed_sack', 'ph:compost_bags', 'ph:wicker_basket_01', 'ph:wooden_bucket_02', 'lp:plastic_bag', 'ph:jug_01', 'lp:water_jug'], stains: 2, rug: true,
    bulk: [...ph('brass_pot_01', 'wooden_bowl_02', 'jug_01', 'can_rusted', 'wicker_basket_01', 'modified_thermos'), 'lp:pot', 'lp:kettle', 'lp:pickle_jar', 'lp:water_jug', 'lp:potted_meat', 'lp:bowl', 'lp:mug', 'lp:empty_jar', 'lp:salted_eggs', 'lp:moon_cheese'],
    peg: ['lp:frying_pan', 'lp:pot', 'lp:knife_kitchen', 'lp:mug', 'lp:kettle', 'lp:can_opener', 'lp:towel_item', 'lp:rag'], conduit: true,
    wall: [['ph:wooden_table_02', 3], ['ph:painted_wooden_table', 2], ['ph:painted_wooden_shelves', 2], ['ph:wooden_display_shelves_01', 1], ['ph:side_table_01', 1], ['ph:lab_shelves', 2], ['ph:barrel_stove', 1]],
    top: [...lpKinds('kitchen', 'kitchen', 'food', 'food'), ...ph('brass_pot_01', 'wooden_bowl_02', 'wooden_cutting_board', 'jug_01', 'lab_kettle', 'modified_thermos', 'wicker_basket_01', 'can_rusted', 'Lantern_01')],
    floor: ph('wooden_bucket_01', 'wooden_bucket_02', 'compost_bags', 'wicker_basket_01', 'Barrel_02', 'plastic_crate_02', 'wooden_stool_01', 'folding_wooden_stool', 'metal_trash_can', 'trashbag', 'plastic_jerrycan', 'wooden_crate_01'),
    hang: pics('menu', 'poster_keep_em_fed', 'poster_quiet_hands_full_bellies', 'calendar', 'ph_earth', 'ph_himal', 'ph_wave'), lamp: LAMPS,
  },
  barracks: {
    edge: ['lp:duffel_bag', 'lp:backpack_hiking', 'lp:backpack_crafted', 'ph:vintage_suitcase', 'lp:briefcase', 'lp:plastic_bag', 'ph:ammo_box', 'lp:sleeping_bag_item'], rug: true,
    bulk: [...ph('cassette_player', 'Lantern_01', 'binoculars', 'modified_thermos'), 'lp:briefcase', 'lp:novel', 'lp:journal', 'lp:book_carpentry', 'lp:book_firstaid', 'lp:radio_portable', 'lp:alarm_clock', 'lp:wristwatch', 'lp:headphones', 'lp:camera_polaroid', 'lp:towel_item', 'lp:pillow_item'],
    peg: lpKinds('cloth', 'personal'),
    wall: [['ph:side_table_01', 3], ['ph:vintage_wooden_drawer_01', 2], ['ph:painted_wooden_shelves', 2], ['ph:small_wooden_table_01', 2], ['ph:lab_shelves', 1], ['ph:lab_tool_chest', 1]],
    top: [...lpKinds('personal', 'personal', 'paper', 'light', 'cloth', 'elec'), ...ph('Lantern_01', 'vintage_oil_lamp', 'cassette_player', 'lab_radio', 'binoculars', 'modified_thermos', 'small_plastic_torch', 'old_gas_mask')],
    floor: [...ph('vintage_suitcase', 'wooden_stool_01', 'folding_wooden_stool', 'wooden_crate_01', 'ammo_box', 'trashbag', 'wicker_basket_01', 'plastic_crate_02', 'wooden_military_crate'), ...lpKinds('camp').filter((k) => /backpack|duffel|tent_kit|sleeping/.test(k)), ...lpKinds('cloth').filter((k) => /blanket|pillow|sleeping|towel/.test(k))],
    hang: pics('ph_crew', 'ph_crew2', 'ph_aurora', 'ph_mars', 'ph_ship', 'ph_earth', 'pinup', 'kid', 'band', 'mars', 'poster_teo_barrera_he_taught_us', 'unaa', 'calendar'), lamp: LAMPS,
  },
  storage: {
    edge: ['lp:feed_sack', 'lp:garbage_bag', 'ph:trashbag', 'ph:compost_bags', 'ph:lab_toolbox', 'lp:toolbox_item', 'ph:ammo_box', 'ph:modular_electric_cables', 'lp:kit_crate', 'ph:lab_carton'], stains: 2,
    bulk: [...ph('lab_carton', 'lab_toolbox', 'ammo_box', 'can_rusted', 'cleaner_tin_01', 'jug_01', 'bleach_bottle', 'multi_cleaner_5_litre', 'lab_gallon', 'wicker_basket_01'), 'lp:kit_crate', 'lp:toolbox_item', 'lp:briefcase', 'lp:fire_extinguisher', 'lp:empty_jar', 'lp:pickle_jar', 'lp:first_aid_kit', 'lp:plastic_bag', 'lp:bleach'],
    peg: lpKinds('tool', 'hardware'), pile: lpKinds('scrap', 'hardware', 'store'), conduit: true,
    wall: [['ph:steel_frame_shelves_03', 3], ['ph:worn_metal_rack', 3], ['ph:lab_shelves', 3], ['ph:lab_storage_cart', 1], ['ph:wooden_display_shelves_01', 1]],
    top: [...lpKinds('store', 'hardware', 'kitchen', 'med', 'camp', 'food'), ...ph('lab_carton', 'lab_carton', 'lab_toolbox', 'ammo_box', 'plastic_crate_02', 'can_rusted', 'cleaner_tin_01', 'jug_01', 'bleach_bottle', 'multi_cleaner_5_litre', 'lab_gallon', 'wicker_basket_01')],
    floor: ph('wooden_crate_01', 'wooden_crate_02', 'wooden_military_crate', 'plastic_crate_02', 'Barrel_01', 'Barrel_02', 'lab_drum', 'compost_bags', 'plastic_jerrycan', 'lab_gas_tank', 'trashbag', 'lab_hand_truck', 'seeding_tray_01', 'ammo_box', 'lab_carton'),
    hang: pics('calendar', 'safety', 'poster_every_plate_counts', 'chart'), lamp: LAMPS,
  },
  pen: {
    edge: ['lp:feed_sack', 'lp:feed_sack', 'ph:compost_bags', 'lp:twigs', 'lp:firewood', 'ph:wooden_bucket_01', 'lp:rope', 'lp:compost'], stains: 1,
    bulk: [...ph('wooden_bucket_02', 'watering_can_metal_01', 'seeding_tray_01', 'wicker_basket_01', 'can_rusted'), 'lp:feed_sack', 'lp:bucket', 'lp:fertilizer', 'lp:compost', 'lp:empty_jar', 'lp:rope'],
    peg: ['lp:shovel', 'lp:hoe', 'lp:shears', 'lp:rope', 'lp:bucket', 'lp:watering_can', 'lp:trowel', 'lp:scissors'], pile: ['lp:feed_sack', 'lp:twigs', 'lp:firewood', 'lp:compost', 'lp:plank', 'lp:rope'],
    wall: [['ph:wooden_table_02', 2], ['ph:painted_wooden_shelves', 2], ['ph:lab_shelves', 1], ['ph:worn_metal_rack', 1]],
    top: [...lpKinds('camp', 'kitchen', 'tool'), ...ph('wooden_bucket_02', 'watering_can_metal_01', 'seeding_tray_01', 'wicker_basket_01', 'trowel_01', 'Lantern_01')],
    floor: [...ph('compost_bags', 'wooden_bucket_01', 'wooden_bucket_02', 'Barrel_02', 'wicker_basket_01', 'watering_can_metal_01', 'rusted_spade_01', 'plastic_broom', 'dustpan', 'trowel_01', 'metal_trash_can', 'wooden_crate_01'), 'lp:feed_sack', 'lp:feed_sack', 'lp:bucket', 'lp:watering_can'],
    hang: pics('poster_care_or_chaos', 'poster_keep_em_fed', 'bio', 'calendar'), lamp: LAMPS,
  },
  med: {
    edge: ['ph:lab_carton', 'ph:trashbag', 'lp:plastic_bag', 'ph:lab_toolbox', 'ph:bleach_bottle', 'lp:first_aid_kit'], rug: true,
    bulk: [...ph('lab_carton', 'bleach_bottle', 'lab_gallon', 'jug_01'), 'lp:first_aid_kit', 'lp:disinfectant', 'lp:empty_jar', 'lp:beaker', 'lp:bandage', 'lp:gauze', 'lp:antibiotics', 'lp:vitamins', 'lp:cough_syrup', 'lp:iron_tonic'],
    peg: [...lpKinds('paper'), 'lp:scissors', 'lp:tweezers', 'lp:splint', 'lp:bandage'],
    wall: [['ph:lab_shelves', 3], ['ph:wooden_display_shelves_01', 2], ['ph:lab_storage_cart', 2], ['ph:small_wooden_table_01', 1], ['ph:side_table_01', 1]],
    top: [...lpKinds('med', 'med', 'med', 'lab', 'paper'), ...ph('lab_gallon', 'bleach_bottle', 'lab_clipboard', 'lab_kettle', 'lab_microscope_old', 'jug_01', 'lab_bunsen')],
    floor: ph('lab_stool_tall', 'lab_stool_low', 'metal_trash_can', 'lab_gas_tank', 'lab_carton', 'plastic_crate_02', 'trashbag', 'wooden_bucket_01'),
    hang: pics('firstaid', 'eye', 'safety', 'poster_care_or_chaos', 'chart'), lamp: LAMPS,
  },
  memorial: {
    wall: [['ph:side_table_01', 2], ['ph:small_wooden_table_01', 1]],
    top: ['lp:candle', 'lp:candle', 'lp:lantern', 'lp:journal', 'lp:notebook', 'lp:compass', 'ph:vintage_oil_lamp', 'ph:Lantern_01', 'ph:lab_plant_small'],
    floor: ph('lab_plant_small', 'wooden_stool_01', 'Lantern_01'),
    hang: pics('poster_teo_barrera_he_taught_us', 'ph_crew', 'ph_crew2', 'ph_earth', 'ph_aurora'), lamp: LAMPS,
  },
};
/** a room's style: its type, else the type its checklist is about, else storage */
export function styleOf(r: Room): Style {
  let t: string | null = null;
  try { const c = r.classify(); t = c.type ?? c.best; } catch { /* a half-built shell */ }
  return STYLE_OF[t ?? ''] ?? 'storage';
}
const FLOOR_TOP: Record<string, number> = { plank: 0.155, concrete: 0.16, brick: 0.12, sheet: 0.12, steel: 0.12 };
export const floorTop = (r: Room) => r.y + (r.floor ? FLOOR_TOP[r.floor] ?? 0.12 : 0.005);
const WALL_IN = 0.14;
const dirOf = (nx: number, nz: number) => (nx > 0.5 ? 0 : nx < -0.5 ? 1 : nz > 0.5 ? 2 : 3);
const hashN = (a: number, b: number) => { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return (h ^ (h >>> 13)) >>> 0; };

/** furnish one finished (enclosed) room; returns the pieces laid */
export function furnishRoom(g: Game, L: DecoLayer, r: Room, seed = 1): number {
  const tag = 'room:' + r.id;
  L.removeTag(tag);
  if (!r.enclosed) return 0;
  const style = styleOf(r), kit = KITS[style], o = r.outline, b0 = boundsOf(o);
  const D = new Dresser(L, tag, hashN(seed + r.id * 7919, b0.x0 * 131 + b0.z0));
  const y = floorTop(r);
  const ok = (x: number, z: number) => insideInset(o, x, z, WALL_IN - 0.02);
  const segs = segments(o);
  const doors = new Set(r.openings.filter((q) => q.kind === 'door').map((q) => q.seg));
  const wins = new Set(r.openings.filter((q) => q.kind !== 'door').map((q) => q.seg));
  // keep-outs: each doorway and the floor inside it, every machine with its work spot and ports, the walks between
  const doorIn: [number, number][] = [];
  for (const s of segs) if (doors.has(s.key)) {
    const ix = s.mx - s.nx * 1.0, iz = s.mz - s.nz * 1.0; doorIn.push([ix, iz]);
    D.keep(Math.min(s.x0, s.x1) - s.nz * 0 - 0.75 * Math.abs(s.nz) - 0.1, Math.min(s.z0, s.z1) - 0.75 * Math.abs(s.nx) - 0.1, Math.max(s.x0, s.x1) + 0.75 * Math.abs(s.nz) + 0.1, Math.max(s.z0, s.z1) + 0.75 * Math.abs(s.nx) + 0.1);
    D.keepPath(s.mx, s.mz, ix, iz, 1.6);
  }
  const f = g.factory;
  for (const m of f?.buildings ?? []) {
    if (!r.contains(m.x, m.z)) continue;
    D.keep(m.cx - 0.12, m.cz - 0.12, m.cx + m.fw + 0.12, m.cz + m.fd + 0.12);
    const ws = workSpot(m, 0.5);
    const spots: [number, number][] = ws ? [[ws.x, ws.z]] : [[m.x + m.fwd[0] * (m.fd / 2 + 0.6), m.z + m.fwd[1] * (m.fd / 2 + 0.6)]];
    for (const a of ['in0', 'in1', 'out', 'bed', 'eat', 'nest', 'beast']) { const p = glbAnchor(m, a); if (p) D.keepDisc(p.x, p.z, 0.55); }
    for (const [sx, sz] of spots) { D.keepDisc(sx, sz, 0.8); for (const [dx, dz] of doorIn) D.keepPath(dx, dz, sx, sz, 1.0); }
  }
  // the beasts' floor in pens: the middle stays open
  if (style === 'pen') { const cx = (b0.x0 + b0.x1) / 2, cz = (b0.z0 + b0.z1) / 2; D.keep(cx - (b0.x1 - b0.x0) / 2 + 1.2, cz - (b0.z1 - b0.z0) / 2 + 1.2, cx + (b0.x1 - b0.x0) / 2 - 1.2, cz + (b0.z1 - b0.z0) / 2 - 1.2); }

  // ---------------------------------------------------------------- along the walls: runs of furniture, tops lined
  const tall = new Set<string>();
  const runs: Seg[][] = [];
  for (const s of segs) { const last = runs[runs.length - 1]; if (doors.has(s.key)) { runs.push([]); continue; } if (last && last.length && last[last.length - 1].side === s.side) last.push(s); else runs.push([s]); }
  for (const run of runs) {
    if (!run.length) continue;
    const s0 = run[0], tx = s0.dx, tz = s0.dz, inx = -s0.nx, inz = -s0.nz, len = run.length;
    const ox = s0.x0 + inx * WALL_IN, oz = s0.z0 + inz * WALL_IN;
    let cur = WALL_IN + D.r(0, 0.15), fails = 0;
    while (cur < len - WALL_IN - 0.3 && fails < 10) {
      const kind = D.wpick(kit.wall), bx = kindBox(kind);
      if (!bx) { fails++; continue; }
      const along = bx[0] >= bx[2] ? bx[0] : bx[2], depth = bx[0] >= bx[2] ? bx[2] : bx[0];
      if (cur + along > len - WALL_IN) { fails++; continue; }
      const ry = Math.atan2(inx, inz) + (bx[0] >= bx[2] ? 0 : Math.PI / 2);
      const cxw = ox + tx * (cur + along / 2) + inx * (depth / 2 + 0.01), czw = oz + tz * (cur + along / 2) + inz * (depth / 2 + 0.01);
      const segAt = run[Math.min(len - 1, Math.floor(cur + along / 2))];
      const isTall = bx[1] > 1.05;
      const underWin = run.some((q, i) => wins.has(q.key) && i + 1 > cur - 0.1 && i < cur + along + 0.1);
      if (isTall && underWin) { cur += 0.25; fails++; continue; }
      const id = D.floor(kind, cxw, y, czw, ry, ok);
      if (!id) { cur += 0.25; fails++; continue; }
      fails = 0;
      if (isTall) for (let i = Math.floor(cur); i < Math.min(len, Math.ceil(cur + along)); i++) tall.add(run[i].key);
      const at: At = { x: cxw, y, z: czw, ry: Math.atan2(inx, inz) + (bx[0] >= bx[2] ? 0 : Math.PI / 2) };
      // the model's origin is its footprint centre (Poly Haven models are centred by the converter)
      const tops = D.tops(kind, at), tidy = /shelves|rack|display|cart/.test(kind);
      // shelves: the bulk of the room's stock (jars, tins, boxes, bottles) with the smaller things between
      const shelf = [...(kit.bulk ?? []), ...(kit.bulk ?? []), ...kit.top.filter((k) => { const b = kindBox(k); return b && Math.max(b[0], b[1], b[2]) >= 0.09; })];
      for (let i = 0; i < tops.length; i++) {
        let t = tops[i];
        const clear = i + 1 < tops.length ? tops[i + 1].y - t.y : 0.6;
        // a bench's top gets a lamp at one end, then clusters front and back
        if (!tidy && i === tops.length - 1 && t.len > 0.8 && D.chance(0.6)) {
          const lamp = D.pick(BENCH_LAMP), lb = kindBox(lamp);
          if (lb && lb[1] < clear) { const c = Math.cos(at.ry), sn = Math.sin(at.ry), lx = t.x1 - 0.14, lz = (t.z0 + t.z1) / 2 + 0.05; D.put(lamp, at.x + lx * c + lz * sn, t.y, at.z - lx * sn + lz * c, at.ry + D.r(-0.4, 0.4)); t = { ...t, x1: t.x1 - 0.28 }; }
        }
        D.fill(at, t, clear, tidy ? shelf : kit.top, { tidy, density: tidy ? 0.35 : 0.3, lpS: tidy ? 1.6 : 1.35, rows: !tidy, gap: tidy ? [0.004, 0.025] : [0.006, 0.04] });
      }
      void segAt;
      // (look3: breathing room between the pieces along a wall)
      cur += along + D.r(0.7, 1.5);
    }
  }
  const pbC = kindBox('lp:pipe');
  // ---------------------------------------------------------------- the floor: crates, drums and sacks in the gaps
  const wallSegs = segs.filter((s) => !doors.has(s.key));
  // the corners: a stack of crates or a huddle of drums and sacks in each
  const corner = kit.floor.filter((k) => /crate|Barrel|drum|carton|compost|trashbag|jerrycan|military|bucket|basket|ammo/.test(k));
  if (corner.length) for (const s of segs) {
    if (!s.corner0 || doors.has(s.key)) continue;
    for (let j = 0, n = 0; j < 8 && n < 1; j++) {
      const kind = D.pick(corner), bx = kindBox(kind); if (!bx) continue;
      const a = WALL_IN + bx[2] / 2 + 0.02 + (n === 2 ? bx[2] + 0.05 : 0), b = WALL_IN + bx[0] / 2 + 0.02 + (n === 1 ? bx[0] + 0.05 : 0);
      const x = s.x0 - s.nx * a + s.dx * b, z = s.z0 - s.nz * a + s.dz * b, ry = Math.atan2(-s.nx, -s.nz) + D.r(-0.12, 0.12);
      if (!D.floor(kind, x, y, z, ry, ok)) continue;
      n++;
      const tops = D.tops(kind, { x, y, z, ry });
      if (tops.length && /crate|carton|military|ammo/.test(kind) && D.chance(0.4)) {
        const t = tops[tops.length - 1];
        if (bx[1] < 0.7) { D.put(kind, x + D.r(-0.03, 0.03), t.y, z + D.r(-0.03, 0.03), ry + D.r(-0.2, 0.2)); const t2 = D.tops(kind, { x, y: t.y, z, ry }); if (t2.length && D.chance(0.6)) D.fill({ x, y: t.y, z, ry }, t2[t2.length - 1], 0.4, kit.top, { density: 0.8, lpS: 1.25 }); }
        else D.fill({ x, y, z, ry }, t, 0.45, kit.top, { density: 0.45, lpS: 1.25 });
      }
    }
  }
  // (look3: a third of the floor stock it had, so the walls and the machines read)
  const nFloor = Math.round(wallSegs.length * 0.4);
  for (let k = 0, placed = 0; k < nFloor * 6 && placed < nFloor; k++) {
    const s = D.pick(wallSegs), kind = D.pick(kit.floor), bx = kindBox(kind);
    if (!bx) continue;
    const t = D.r(0.2, 0.8), dep = Math.min(bx[0], bx[2]);
    const x = s.x0 + s.dx * t - s.nx * (WALL_IN + dep / 2 + D.r(0.02, 0.3)), z = s.z0 + s.dz * t - s.nz * (WALL_IN + dep / 2 + D.r(0.02, 0.3));
    const ry = Math.atan2(-s.nx, -s.nz) + (bx[0] >= bx[2] ? 0 : Math.PI / 2) + D.r(-0.35, 0.35);
    const id = D.floor(kind, x, y, z, ry, ok);
    if (!id) continue;
    placed++;
    // a crate gets another on top, or a few things
    if (/crate|ammo_box|carton|drum|Barrel/.test(kind) && D.chance(0.35)) {
      const at: At = { x, y, z, ry };
      const tops = D.tops(kind, at);
      if (tops.length) {
        const t = tops[tops.length - 1];
        if (/crate_01|plastic_crate|carton/.test(kind) && D.chance(0.4)) D.put(kind, x + D.r(-0.03, 0.03), t.y, z + D.r(-0.03, 0.03), ry + D.r(-0.25, 0.25));
        else D.fill(at, t, 0.45, kit.top, { density: 0.45, lpS: 1.25 });
      }
    }
  }
  // ---------------------------------------------------------------- the edges: sacks, toolboxes, cable coils within 1 m of the walls
  if (kit.edge) for (const s of wallSegs) if (D.chance(0.25)) for (let k = 0, n = 0; k < 6 && n < 1; k++) {
    const kind = D.pick(kit.edge), bx = kindBox(kind); if (!bx) continue;
    const q = kind.startsWith('lp:') ? 1.35 : 1, dep = Math.min(bx[0], bx[2]) * q, out = WALL_IN + dep / 2 + D.r(0.02, Math.max(0.03, 0.95 - WALL_IN - dep));
    const t = D.r(0.15, 0.85), x = s.x0 + s.dx * t - s.nx * out, z = s.z0 + s.dz * t - s.nz * out;
    if (D.floor(kind, x, y, z, Math.atan2(-s.nx, -s.nz) + D.r(-0.6, 0.6), ok, q !== 1 ? { s: q } : {})) n++;
  }
  // a cable run along the foot of each wall run, between the studs and the furniture
  if (kit.conduit && pbC) for (const run of runs) {
    if (run.length < 2 || !D.chance(0.6)) continue;
    const s0 = run[0], inx = -s0.nx, inz = -s0.nz, off = WALL_IN - 0.015;
    D.put('lp:pipe', s0.x0 + s0.dx * (run.length / 2) + inx * off, y, s0.z0 + s0.dz * (run.length / 2) + inz * off, Math.atan2(-s0.dz, s0.dx), { sv: [(run.length - 0.25) / pbC[0], 0.4, 0.4], lod: 0 });
  }
  // stains on the boards (oil by the machines and walls) and a rug on the open floor: flat, under everything
  const mach = (f?.buildings ?? []).filter((m) => r.contains(m.x, m.z));
  const overM = (x0: number, z0: number, x1: number, z1: number) => mach.some((m) => x1 > m.cx - 0.05 && x0 < m.cx + m.fw + 0.05 && z1 > m.cz - 0.05 && z0 < m.cz + m.fd + 0.05);
  const flatOn = (kind: string, sc: number, dy: number, tries: number, where: () => [number, number]) => {
    const [pw, ph] = picSize(kind.slice(4)), w = pw * sc, h = ph * sc;
    for (let k = 0; k < tries; k++) {
      const [x, z] = where(), ry = D.chance(0.5) ? 0 : Math.PI / 2, hx = (ry ? h : w) / 2, hz = (ry ? w : h) / 2;
      if (![[x - hx, z - hz], [x + hx, z - hz], [x - hx, z + hz], [x + hx, z + hz]].every(([a, b]) => ok(a, b)) || overM(x - hx, z - hz, x + hx, z + hz)) continue;
      // the picture stands on its bottom edge: laid flat it reaches back from its origin
      D.ids.push(L.add({ kind, x: x + Math.sin(ry) * h / 2, y: y + dy, z: z + Math.cos(ry) * h / 2, ry, rx: -Math.PI / 2, s: sc, tag, lod: 1 }));
      return true;
    }
    return false;
  };
  if (kit.rug) for (const sc of [2.4, 2.0, 1.6]) if (flatOn('pic:rug', sc, 0.008, 30, () => [D.r(b0.x0 + 0.9, b0.x1 - 0.9), D.r(b0.z0 + 0.9, b0.z1 - 0.9)])) break;
  for (let k = 0; k < Math.min(1, kit.stains ?? 0); k++) flatOn('pic:oilstain', D.r(1.6, 2.6), 0.011 + k * 0.002, 8, () => { const m = mach.length && D.chance(0.6) ? D.pick(mach) : null; return m ? [m.x + D.r(-1.2, 1.2), m.z + D.r(-1.2, 1.2)] : [D.r(b0.x0 + 0.5, b0.x1 - 0.5), D.r(b0.z0 + 0.5, b0.z1 - 0.5)]; });
  // ---------------------------------------------------------------- dropped things: a few small pieces on the open floor
  const small = kit.top.filter((k) => { const b = kindBox(k); return b && Math.max(b[0], b[2]) < 0.35; });
  const nSmall = Math.round(((b0.x1 - b0.x0) * (b0.z1 - b0.z0)) / 48);
  for (let k = 0, n = 0; k < nSmall * 8 && n < nSmall; k++) {
    const x = D.r(b0.x0 + 0.4, b0.x1 - 0.4), z = D.r(b0.z0 + 0.4, b0.z1 - 0.4);
    if (D.floor(D.pick(small), x, y, z, D.r(0, Math.PI * 2), ok)) n++;
  }
  // ---------------------------------------------------------------- scrap piles against the walls (flat pieces stacked)
  if (kit.pile) for (let p = 0, np = 1 + (wallSegs.length > 18 ? 1 : 0); p < np; p++) {
    const s = D.pick(wallSegs), cx = s.mx - s.nx * (WALL_IN + 0.45), cz = s.mz - s.nz * (WALL_IN + 0.45);
    for (let k = 0; k < 9; k++) {
      const kind = D.pick(kit.pile), b = kindBox(kind); if (!b) continue;
      const x = cx + D.r(-0.45, 0.45), z = cz + D.r(-0.3, 0.3), ry = D.r(0, Math.PI * 2);
      if (!D.floor(kind, x, y, z, ry, ok, { s: 1.25 })) continue;
      if (b[1] * 1.25 < 0.07) for (let j = 1, n = Math.floor(D.r(1, 4)); j <= n; j++) D.put(kind, x + D.r(-0.04, 0.04), y + b[1] * 1.25 * j, z + D.r(-0.04, 0.04), ry + D.r(-0.5, 0.5), { s: 1.25 });
    }
  }
  // ---------------------------------------------------------------- on the walls: a clock, pegboards, pictures, lamps, conduit
  const plain = wallSegs.filter((s) => !wins.has(s.key) && !tall.has(s.key));
  const clockCands = plain.filter((s) => s.along % 3 !== 1), clockSeg = clockCands.length ? D.pick(clockCands) : null;
  const peg = (kit.peg ?? []).filter((k) => { const b = kindBox(k); return b && b[1] < 0.08 && Math.max(b[0], b[2]) < 0.4 && Math.max(b[0], b[2]) > 0.08; });
  for (const s of wallSegs) {
    if (wins.has(s.key)) continue;
    const inx = -s.nx, inz = -s.nz, ry = Math.atan2(inx, inz), wall = dirOf(s.nx, s.nz);
    const fx = s.mx + inx * (WALL_IN - 0.035), fz = s.mz + inz * (WALL_IN - 0.035);
    if (s === clockSeg) { D.put('pic:clock', fx, y + 1.9, fz, ry, { wall }); continue; }
    if (!tall.has(s.key) && peg.length && D.chance(0.3)) {
      // a pegboard over the bench with the tools hung on it, each square to the board
      D.put('pic:pegboard', fx, y + 1.15, fz, ry, { wall });
      const tx = Math.cos(ry), tz = -Math.sin(ry), base = 0.006;
      for (let u = -0.31, k = 0; u < 0.31 && k < 7; k++) {
        const kind = D.pick(peg), b = kindBox(kind)!, along = b[0] >= b[2], len = along ? b[0] : b[2], wid = along ? b[2] : b[0];
        if (u + wid > 0.32) break;
        const vt = u + wid / 2, vy = y + 1.15 + 0.4 - len / 2 - D.r(0, 0.06);
        const bx = fx + inx * base, bz = fz + inz * base;
        if (along) D.ids.push(D.L.add({ kind, x: bx + tx * (vt - b[4]), y: vy - b[3], z: bz + tz * (vt - b[4]), ry: ry + Math.PI / 2, rz: Math.PI / 2, wall, tag: D.tag }));
        else D.ids.push(D.L.add({ kind, x: bx + tx * (vt + b[3]), y: vy - b[4], z: bz + tz * (vt + b[3]), ry: ry + Math.PI, rx: -Math.PI / 2, wall, tag: D.tag }));
        u += wid + D.r(0.03, 0.07);
      }
      continue;
    }
    if (!tall.has(s.key) && D.chance(0.4)) {
      const pic = D.pick(kit.hang), off = D.r(-0.18, 0.18);
      D.put(pic, fx + s.dx * off, y + D.r(1.15, 1.45), fz + s.dz * off, ry, { rz: D.r(-0.07, 0.07), wall });
      if (D.chance(0.15)) { const p2 = D.pick(pics('ph_crew', 'ph_earth', 'ph_mars', 'ph_wave', 'ph_aurora', 'ph_himal', 'ph_ship', 'ph_crew2')); D.put(p2, fx + s.dx * (off + (off > 0 ? -0.36 : 0.36)), y + D.r(1.25, 1.6), fz + s.dz * (off + (off > 0 ? -0.36 : 0.36)), ry, { rz: D.r(-0.15, 0.15), wall }); }
    }
    if (s.along % 3 === 1 && D.chance(0.7)) {
      const lamp = D.pick(kit.lamp), bx = kindBox(lamp);
      if (bx) D.put(lamp, fx + inx * (bx[2] / 2), y + 2.05, fz + inz * (bx[2] / 2), ry, { wall });
    }
  }
  // a conduit along each wall run, under the plate
  const pb = kindBox('lp:pipe');
  if (kit.conduit && pb) for (const run of runs) {
    if (run.length < 2) continue;
    const s0 = run[0], inx = -s0.nx, inz = -s0.nz, len = run.length - 0.3, wall = dirOf(s0.nx, s0.nz);
    const off = WALL_IN - 0.035 + pb[2] / 2;
    const cx = s0.x0 + s0.dx * (run.length / 2) + inx * off, cz = s0.z0 + s0.dz * (run.length / 2) + inz * off;
    D.put('lp:pipe', cx, y + 2.45, cz, Math.atan2(-s0.dz, s0.dx), { sv: [len / pb[0], 1, 1], wall, lod: 1 });
  }
  return D.ids.length;
}
