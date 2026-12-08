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

export type Style = 'workshop' | 'lab' | 'kitchen' | 'barracks' | 'storage' | 'pen' | 'med' | 'memorial';
const STYLE_OF: Record<string, Style> = {
  workshop: 'workshop', smelthouse: 'workshop', gene_lab: 'lab', research_room: 'lab', messhall: 'kitchen', bunkhouse: 'barracks',
  storeroom: 'storage', breeding_pen: 'pen', barn: 'pen', pen: 'pen', clinic: 'med', memorial: 'memorial',
};
type W = readonly (readonly [string, number])[];
interface Kit { wall: W; top: string[]; floor: string[]; hang: string[]; lamp: string[] }
const LAMPS = ph('industrial_wall_sconce', 'industrial_caged_sconce', 'lab_wall_lamp');
const KITS: Record<Style, Kit> = {
  workshop: {
    wall: [['ph:wooden_table_02', 3], ['ph:painted_wooden_table', 2], ['ph:lab_tool_cart', 2], ['ph:worn_metal_rack', 2], ['ph:lab_shelves', 2], ['ph:steel_frame_shelves_03', 1], ['ph:lab_tool_chest', 2], ['ph:lab_welder', 1], ['ph:old_drill_press', 1], ['ph:vintage_wooden_drawer_01', 1]],
    top: [...lpKinds('tool', 'tool', 'hardware', 'hardware', 'scrap'), ...ph('Drill_01', 'brass_blowtorch', 'measuring_tape_01', 'screwdrivers_02', 'tongue_groove_pliers', 'can_rusted', 'lubricant_spray', 'spray_paint_bottles', 'lab_toolbox', 'cleaner_tin_01', 'lightbulb_01', 'small_plastic_torch', 'propane_torch', 'pipe_wrench', 'flathead_screwdriver', 'wooden_hammer_01', 'rusted_hacksaw', 'crowbar_01', 'hatchet', 'cassette_player', 'lab_radio')],
    floor: ph('Barrel_01', 'Barrel_02', 'wooden_crate_01', 'plastic_crate_02', 'lab_drum', 'plastic_jerrycan', 'multi_cleaner_5_litre', 'old_tyre', 'rusted_wheel_rim_01', 'modular_electric_cables', 'lab_gas_tank', 'lab_propane', 'old_military_compressor', 'metal_trash_can', 'wooden_bucket_01', 'sledgehammer_01', 'rusted_spade_01', 'plastic_broom', 'tire_pump', 'lab_hand_truck', 'lab_power_box', 'ammo_box', 'wooden_stool_01', 'metal_stool_03'),
    hang: pics('tools', 'safety', 'poster_build_for_the_colony', 'poster_every_plate_counts', 'chart', 'reactor', 'pinup', 'calendar', 'unaa'), lamp: LAMPS,
  },
  lab: {
    wall: [['ph:lab_shelves', 4], ['ph:wooden_display_shelves_01', 2], ['ph:lab_storage_cart', 2], ['ph:lab_tool_cart', 1], ['ph:small_wooden_table_01', 2], ['ph:painted_wooden_shelves', 2], ['ph:standing_chalkboard_01', 1], ['ph:steel_frame_shelves_03', 1]],
    top: [...lpKinds('lab', 'lab', 'lab', 'med', 'paper'), ...ph('lab_bunsen', 'lab_chem_set', 'lab_microscope_old', 'lab_gallon', 'lab_kettle', 'lab_stationery', 'lab_clipboard', 'jug_01', 'bleach_bottle', 'lab_carton', 'lab_plant_small', 'seeding_tray_01', 'lab_radio')],
    floor: ph('lab_drum', 'lab_gas_tank', 'lab_carton', 'plastic_crate_02', 'metal_trash_can', 'lab_stool_tall', 'lab_stool_low', 'wooden_crate_02', 'modular_electric_cables', 'lab_power_box', 'lab_propane', 'lab_plant_small', 'trashbag'),
    hang: pics('bio', 'nebula', 'chart', 'eye', 'poster_splice_for_strength', 'poster_the_eagle_watches', 'saturn', 'planet', 'earth', 'band'), lamp: LAMPS,
  },
  kitchen: {
    wall: [['ph:wooden_table_02', 3], ['ph:painted_wooden_table', 2], ['ph:painted_wooden_shelves', 2], ['ph:wooden_display_shelves_01', 1], ['ph:side_table_01', 1], ['ph:lab_shelves', 2], ['ph:barrel_stove', 1]],
    top: [...lpKinds('kitchen', 'kitchen', 'food', 'food'), ...ph('brass_pot_01', 'wooden_bowl_02', 'wooden_cutting_board', 'jug_01', 'lab_kettle', 'modified_thermos', 'wicker_basket_01', 'can_rusted', 'Lantern_01')],
    floor: ph('wooden_bucket_01', 'wooden_bucket_02', 'compost_bags', 'wicker_basket_01', 'Barrel_02', 'plastic_crate_02', 'wooden_stool_01', 'folding_wooden_stool', 'metal_trash_can', 'trashbag', 'plastic_jerrycan', 'wooden_crate_01'),
    hang: pics('menu', 'poster_keep_em_fed', 'poster_quiet_hands_full_bellies', 'calendar', 'ph_earth', 'ph_himal', 'ph_wave'), lamp: LAMPS,
  },
  barracks: {
    wall: [['ph:side_table_01', 3], ['ph:vintage_wooden_drawer_01', 2], ['ph:painted_wooden_shelves', 2], ['ph:small_wooden_table_01', 2], ['ph:lab_shelves', 1], ['ph:lab_tool_chest', 1]],
    top: [...lpKinds('personal', 'personal', 'paper', 'light', 'cloth', 'elec'), ...ph('Lantern_01', 'vintage_oil_lamp', 'cassette_player', 'lab_radio', 'binoculars', 'modified_thermos', 'small_plastic_torch', 'old_gas_mask')],
    floor: [...ph('vintage_suitcase', 'wooden_stool_01', 'folding_wooden_stool', 'wooden_crate_01', 'ammo_box', 'trashbag', 'wicker_basket_01', 'plastic_crate_02', 'wooden_military_crate'), ...lpKinds('camp').filter((k) => /backpack|duffel|tent_kit|sleeping/.test(k)), ...lpKinds('cloth').filter((k) => /blanket|pillow|sleeping|towel/.test(k))],
    hang: pics('ph_crew', 'ph_crew2', 'ph_aurora', 'ph_mars', 'ph_ship', 'ph_earth', 'pinup', 'kid', 'band', 'mars', 'poster_teo_barrera_he_taught_us', 'unaa', 'calendar'), lamp: LAMPS,
  },
  storage: {
    wall: [['ph:steel_frame_shelves_03', 3], ['ph:worn_metal_rack', 3], ['ph:lab_shelves', 3], ['ph:lab_storage_cart', 1], ['ph:wooden_display_shelves_01', 1]],
    top: [...lpKinds('store', 'hardware', 'kitchen', 'med', 'camp', 'food'), ...ph('lab_carton', 'lab_carton', 'lab_toolbox', 'ammo_box', 'plastic_crate_02', 'can_rusted', 'cleaner_tin_01', 'jug_01', 'bleach_bottle', 'multi_cleaner_5_litre', 'lab_gallon', 'wicker_basket_01')],
    floor: ph('wooden_crate_01', 'wooden_crate_02', 'wooden_military_crate', 'plastic_crate_02', 'Barrel_01', 'Barrel_02', 'lab_drum', 'compost_bags', 'plastic_jerrycan', 'lab_gas_tank', 'trashbag', 'lab_hand_truck', 'seeding_tray_01', 'ammo_box', 'lab_carton'),
    hang: pics('calendar', 'safety', 'poster_every_plate_counts', 'chart'), lamp: LAMPS,
  },
  pen: {
    wall: [['ph:wooden_table_02', 2], ['ph:painted_wooden_shelves', 2], ['ph:lab_shelves', 1], ['ph:worn_metal_rack', 1]],
    top: [...lpKinds('camp', 'kitchen', 'tool'), ...ph('wooden_bucket_02', 'watering_can_metal_01', 'seeding_tray_01', 'wicker_basket_01', 'trowel_01', 'Lantern_01')],
    floor: [...ph('compost_bags', 'wooden_bucket_01', 'wooden_bucket_02', 'Barrel_02', 'wicker_basket_01', 'watering_can_metal_01', 'rusted_spade_01', 'plastic_broom', 'dustpan', 'trowel_01', 'metal_trash_can', 'wooden_crate_01'), 'lp:feed_sack', 'lp:feed_sack', 'lp:bucket', 'lp:watering_can'],
    hang: pics('poster_care_or_chaos', 'poster_keep_em_fed', 'bio', 'calendar'), lamp: LAMPS,
  },
  med: {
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
      const tops = D.tops(kind, at);
      for (let i = 0; i < tops.length; i++) {
        const t = tops[i], clear = i + 1 < tops.length ? tops[i + 1].y - t.y : 0.6;
        D.fill(at, t, clear, kit.top, { tidy: /shelves|rack|display/.test(kind), density: 0.9 });
      }
      void segAt;
      cur += along + D.r(0.02, 0.25);
    }
  }
  // ---------------------------------------------------------------- the floor: crates, drums and sacks in the gaps
  const wallSegs = segs.filter((s) => !doors.has(s.key));
  const nFloor = Math.round(wallSegs.length * 0.9);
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
    if (/crate|ammo_box|carton|drum|Barrel/.test(kind) && D.chance(0.7)) {
      const at: At = { x, y, z, ry };
      const tops = D.tops(kind, at);
      if (tops.length) {
        const t = tops[tops.length - 1];
        if (/crate_01|plastic_crate|carton/.test(kind) && D.chance(0.4)) D.put(kind, x + D.r(-0.03, 0.03), t.y, z + D.r(-0.03, 0.03), ry + D.r(-0.25, 0.25));
        else D.fill(at, t, 0.45, kit.top, { density: 0.75 });
      }
    }
  }
  // ---------------------------------------------------------------- dropped things: a few small pieces on the open floor
  const small = kit.top.filter((k) => { const b = kindBox(k); return b && Math.max(b[0], b[2]) < 0.35; });
  const nSmall = Math.round(((b0.x1 - b0.x0) * (b0.z1 - b0.z0)) / 5);
  for (let k = 0, n = 0; k < nSmall * 8 && n < nSmall; k++) {
    const x = D.r(b0.x0 + 0.4, b0.x1 - 0.4), z = D.r(b0.z0 + 0.4, b0.z1 - 0.4);
    if (D.floor(D.pick(small), x, y, z, D.r(0, Math.PI * 2), ok)) n++;
  }
  // ---------------------------------------------------------------- on the walls: pictures and lamps
  for (const s of wallSegs) {
    if (wins.has(s.key)) continue;
    const inx = -s.nx, inz = -s.nz, ry = Math.atan2(inx, inz), wall = dirOf(s.nx, s.nz);
    const fx = s.mx + inx * (WALL_IN - 0.035), fz = s.mz + inz * (WALL_IN - 0.035);
    if (!tall.has(s.key) && D.chance(0.62)) {
      const pic = D.pick(kit.hang), off = D.r(-0.18, 0.18);
      D.put(pic, fx + s.dx * off, y + D.r(1.15, 1.45), fz + s.dz * off, ry, { rz: D.r(-0.07, 0.07), wall });
      if (D.chance(0.35)) { const p2 = D.pick(pics('ph_crew', 'ph_earth', 'ph_mars', 'ph_wave', 'ph_aurora', 'ph_himal', 'ph_ship', 'ph_crew2')); D.put(p2, fx + s.dx * (off + (off > 0 ? -0.36 : 0.36)), y + D.r(1.25, 1.6), fz + s.dz * (off + (off > 0 ? -0.36 : 0.36)), ry, { rz: D.r(-0.15, 0.15), wall }); }
    }
    if (s.along % 3 === 1 && D.chance(0.7)) {
      const lamp = D.pick(kit.lamp), bx = kindBox(lamp);
      if (bx) D.put(lamp, fx + inx * (bx[2] / 2), y + 2.05, fz + inz * (bx[2] / 2), ry, { wall });
    }
  }
  return D.ids.length;
}
