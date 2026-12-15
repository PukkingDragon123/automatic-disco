// DECO · the fixed sites, dressed once the colony is down (and the machines' surroundings as they are built):
//   the POD          a working yard round the landed pod: crates and drums in clusters, jerrycans, cable runs,
//                    a hand truck, toolboxes, spare parts; clear of the pod itself, its structures and machines
//   TEO'S CAMP       six years of living: pots and bowls by the fire, a kettle, books and a radio, his tools,
//                    tins and jars, buckets, a lantern, a chalkboard of notes, photos propped up
//   the WRECK        scrap shed along the skid: torn sheet, pipe, wiring, boards, a tyre and rims, the duct, tins,
//                    an ammo box; PICKABLE: the claw or the carrier's winch takes them as salvage (salvage.ts)
//   MACHINES         oil cans, spare parts and toolboxes round each machine outside a room (never its work spot,
//                    its ports or its front)
//   TRAILS           the walked routes from the pod to the camp, the wreck and the survey lines: stone cairns,
//                    survey stakes with a glowstick taped on, dropped gear (pickable)
// Everything stands on the ground (corner heights checked: no slopes, nothing floats), clear of trees, rocks, water,
// rooms, the camp's own pieces and the wreck's (rays against them), deterministic per seed.
import * as THREE from 'three';
import type { Game } from '../game/game';
import { roomsOf } from '../rooms/system';
import { boundsOf } from '../rooms/grid';
import { workSpot, glbAnchor } from '../factory/glbMachines';
import { wreckIn } from '../models/debris';
import { anyG } from '../research/util';
import { Dresser, lpKinds, ph, pics, type At } from './dress';
import { kindBox, type DecoLayer, type Pick } from './layer';
import { GEAR, SCRAP, pickOf } from './kinds';


const OUT_S = 1.6;
type Probe = (x: number, z: number) => number | null;
interface Ctx { g: Game; L: DecoLayer; gy: (x: number, z: number) => number; tree: (x: number, z: number, r: number) => boolean; blocked: (x: number, z: number, r: number, skip?: object) => boolean }

function ctxOf(g: Game, L: DecoLayer): Ctx {
  const G = anyG(g), N = G.region.N as number;
  const gy = (x: number, z: number) => G.world.surfaceY(Math.max(0, Math.min(N - 0.01, x)), Math.max(0, Math.min(N - 0.01, z))) as number;
  const tree = (x: number, z: number, r: number) => { let t = false; G.world.flora.near(x, z, r + 0.5, (i: number) => { if (G.world.flora.species[G.world.flora.sp[i]]?.tree) t = true; }); return t; };
  const blocked = (x: number, z: number, r: number, skip?: object) => {
    if (x < 2 || z < 2 || x > N - 2 || z > N - 2) return true;
    const R = G.region;
    if (R.isWater?.(x, z)) return true;
    const col = g.colony;
    if (col) {
      if (Math.hypot(x - col.pod.x, z - col.pod.z) < 4.2 + r) return true;
      for (const s of col.structures as { x: number; z: number }[]) if (Math.hypot(x - s.x, z - s.z) < 1.6 + r) return true;
    }
    for (const b of g.factory?.buildings ?? []) if (b !== skip && x > b.cx - 0.5 - r && x < b.cx + b.fw + 0.5 + r && z > b.cz - 0.5 - r && z < b.cz + b.fd + 0.5 + r) return true;
    const rooms = roomsOf(g);
    for (const rm of rooms?.set.list ?? []) { const q = boundsOf(rm.outline); if (x > q.x0 - 1.2 - r && x < q.x1 + 1.2 + r && z > q.z0 - 1.2 - r && z < q.z1 + 1.2 + r) return true; }
    for (const k of R.rocks as { x: number; z: number; sx: number; sz: number; kind: string }[]) if (k.kind !== 'floater' && Math.abs(k.x - x) < 6 && Math.abs(k.z - z) < 6 && Math.hypot(k.x - x, k.z - z) < Math.max(k.sx, k.sz) * 0.75 + r + 0.2) return true;
    return tree(x, z, r);
  };
  return { g, L, gy, tree, blocked };
}

/** a probe against some objects: the highest hit under (x, z), or null */
function prober(objs: THREE.Object3D[]): Probe {
  const ray = new THREE.Raycaster(), v = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  // solid meshes only: the smoke, sparks and glow (points, sprites, see-through quads) are not in the way
  const solid: THREE.Object3D[] = [];
  for (const o of objs) o.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh && !(Array.isArray(m.material) ? m.material.every((q) => q.transparent) : m.material.transparent)) solid.push(m); });
  return (x, z) => { ray.set(v.set(x, 200, z), down); const h = ray.intersectObjects(solid, false); return h.length ? h[0].point.y : null; };
}

/** stand a kind on open ground at (x, z): its four corners within 12 cm of level, no obstacle or probe hit over it */
function ground(c: Ctx, D: Dresser, kind: string, x: number, z: number, ry: number, probe?: Probe, extra: { pick?: Pick; s?: number; rx?: number } = {}): number {
  // LIMBOPHOBIA's items are true to size: outdoors, seen from the colony camera, they are shown a little larger
  const sc = extra.s ?? (kind.startsWith('lp:') ? OUT_S : 1), f0 = D.foot(kind, x, z, ry, 0.02); if (!f0) return 0;
  const f = f0.map((v, i) => (i % 2 ? z : x) + (v - (i % 2 ? z : x)) * sc) as [number, number, number, number];
  const r = Math.max(f[2] - f[0], f[3] - f[1]) / 2;
  if (c.blocked(x, z, r) || !D.free(...f)) return 0;
  // the support under each corner: the ground, or a flat surface of the site's own (the camp's sand, the scorch)
  let onSite = false;
  const hs = [[f[0], f[1]], [f[2], f[1]], [f[0], f[3]], [f[2], f[3]], [x, z]].map(([px, pz]) => { const gy = c.gy(px, pz), h = probe?.(px, pz); if (h != null && h > gy + 0.005) { onSite = true; return h; } return gy; });
  const lo = Math.min(...hs), hi = Math.max(...hs);
  if (hi - lo > (onSite ? 0.1 : 0.14)) return 0;
  D.take(...f);
  // a tilted piece (a torn panel on the rubble): its low edge is sunk into the ground, never floating
  const sink = extra.rx ? Math.abs(Math.sin(extra.rx)) * (f[3] - f[1] + f[2] - f[0]) * 0.18 : 0;
  return D.put(kind, x, lo - sink, z, ry, { ...(extra.pick ? { pick: extra.pick } : {}), ...(sc !== 1 ? { s: sc } : {}), ...(extra.rx ? { rx: extra.rx } : {}) });
}

// ------------------------------------------------------------------ the pod's yard
const YARD = ph('wooden_crate_01', 'wooden_crate_02', 'wooden_military_crate', 'plastic_crate_02', 'Barrel_01', 'Barrel_02', 'lab_drum', 'plastic_jerrycan', 'lab_gas_tank', 'lab_propane', 'modular_electric_cables', 'lab_hand_truck', 'lab_toolbox', 'ammo_box', 'old_tyre', 'lab_power_box', 'lab_welder', 'old_military_compressor', 'metal_trash_can', 'compost_bags', 'portable_searchlight', 'tire_pump');
const SMALL = [...lpKinds('tool', 'hardware', 'scrap'), ...ph('can_rusted', 'cleaner_tin_01', 'lubricant_spray', 'multi_cleaner_5_litre', 'spray_paint_bottles', 'Drill_01', 'pipe_wrench', 'crowbar_01', 'sledgehammer_01', 'rusted_spade_01', 'lab_toolbox')];
function podYard(c: Ctx, seed: number) {
  const col = c.g.colony; if (!col) return;
  const D = new Dresser(c.L, 'site:pod', seed * 31 + 7);
  // (look3: four deliberate clusters with open ground between them, not a ring of clutter)
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + D.r(-0.3, 0.3), d = D.r(5.6, 8.5);
    const cx = col.pod.x + Math.cos(a) * d, cz = col.pod.z + Math.sin(a) * d, yaw = a + Math.PI / 2 + D.r(-0.3, 0.3);
    // a cluster: two or three big pieces, then small things round them and on their tops
    for (let j = 0; j < 3; j++) {
      const kind = D.pick(YARD), x = cx + D.r(-1.2, 1.2), z = cz + D.r(-1.2, 1.2), ry = yaw + (D.chance(0.5) ? Math.PI / 2 : 0) + D.r(-0.15, 0.15);
      const id = ground(c, D, kind, x, z, ry); if (!id) continue;
      const at = { x, y: c.L.piece(id)!.y, z, ry }, tops = D.tops(kind, at);
      if (tops.length && D.chance(0.25)) D.fill(at, tops[tops.length - 1], 0.5, SMALL, { density: 0.4 });
    }
    for (let j = 0; j < 2; j++) ground(c, D, D.pick(SMALL), cx + D.r(-1.6, 1.6), cz + D.r(-1.6, 1.6), D.r(0, 6.28));
  }
}

// ------------------------------------------------------------------ Teo's camp
const CAMP_FLOOR = [...ph('brass_pot_01', 'wooden_bucket_01', 'wooden_bucket_02', 'wicker_basket_01', 'plastic_jerrycan', 'jug_01', 'Lantern_01', 'vintage_oil_lamp', 'lab_kettle', 'vintage_suitcase', 'ammo_box', 'wooden_crate_01', 'wooden_cutting_board', 'wooden_bowl_02', 'hatchet', 'handsaw_wood', 'rusted_spade_01', 'can_rusted', 'watering_can_metal_01', 'cassette_player', 'lab_radio', 'modified_thermos', 'binoculars', 'old_gas_mask', 'barrel_stove', 'seeding_tray_01', 'wooden_stool_01', 'folding_wooden_stool'),
  ...lpKinds('camp', 'kitchen', 'personal', 'paper', 'light')];
const CAMP_PH = CAMP_FLOOR.filter((k) => k.startsWith('ph:'));
const CAMP_LP = CAMP_FLOOR.filter((k) => { const b = kindBox(k); return k.startsWith('lp:') && b && !(b[1] > 0.25 && b[1] > 2.2 * Math.max(b[0], b[2])); });
const COOK = ['ph:brass_pot_01', 'ph:lab_kettle', 'ph:wooden_bowl_02', 'lp:pot', 'lp:kettle', 'lp:frying_pan', 'lp:mug', 'lp:bowl', 'lp:canteen', 'ph:can_rusted', 'lp:water_jug'];
const LINE = ['lp:towel_item', 'lp:rag', 'lp:rag_dirty', 'lp:bedsheet', 'lp:cloth', 'lp:denim_strips', 'lp:cloth_strips', 'lp:blanket'];
/** a drying line: two pipe poles 2.4 m apart, a cord between them, washing hung on it */
function dryingLine(c: Ctx, D: Dresser, fx: number, fz: number, probe: Probe) {
  const pb = kindBox('lp:pipe'); if (!pb) return;
  for (let k = 0; k < 30; k++) {
    const a = D.r(0, Math.PI * 2), d = D.r(2.6, 4.6), mx = fx + Math.cos(a) * d, mz = fz + Math.sin(a) * d, t = a + Math.PI / 2 + D.r(-0.4, 0.4);
    const ux = Math.cos(t), uz = Math.sin(t), L = 2.4;
    const ends = [[mx - ux * L / 2, mz - uz * L / 2], [mx + ux * L / 2, mz + uz * L / 2]];
    // the whole strip under the line must be clear ground
    let ok = true;
    for (let i = 0; i <= 8 && ok; i++) { const px = ends[0][0] + ux * L * i / 8, pz = ends[0][1] + uz * L * i / 8, h = probe(px, pz); if (c.blocked(px, pz, 0.3) || !D.free(px - 0.3, pz - 0.3, px + 0.3, pz + 0.3) || (h !== null && h > c.gy(px, pz) + 0.05)) ok = false; }
    if (!ok) continue;
    for (let i = 0; i <= 8; i++) { const px = ends[0][0] + ux * L * i / 8, pz = ends[0][1] + uz * L * i / 8; D.take(px - 0.3, pz - 0.3, px + 0.3, pz + 0.3); }
    const H = 1.75, sv: [number, number, number] = [(H + 0.2) / pb[0], 1.3, 1.3];
    for (const [px, pz] of ends) D.put('lp:pipe', px, c.gy(px, pz) - 0.2 + (H + 0.2) / 2, pz, 0, { rz: Math.PI / 2, sv, lod: 1 });
    const gyM = (c.gy(ends[0][0], ends[0][1]) + c.gy(ends[1][0], ends[1][1])) / 2, cy = gyM + H - 0.06, ry = Math.atan2(-uz, ux);
    D.put('lp:pipe', mx, cy, mz, ry, { sv: [L / pb[0], 0.35, 0.35], lod: 1 });
    // the washing: flat cloth hung square to the line, its top on the cord
    let u = -L / 2 + 0.25;
    for (let j = 0; j < 12 && u < L / 2 - 0.25; j++) {
      const kind = D.pick(LINE), b = kindBox(kind); if (!b || b[1] > 0.08) continue;
      const along = b[0] >= b[2], len = along ? b[0] : b[2], wid = along ? b[2] : b[0];
      if (len > 1.1 || u + wid > L / 2 - 0.2) { u += 0.1; continue; }
      const vt = u + wid / 2, vy = cy - len / 2, nry = ry, tx = Math.cos(nry), tz = -Math.sin(nry);
      if (along) D.ids.push(D.L.add({ kind, x: mx + tx * (vt - b[4]), y: vy - b[3], z: mz + tz * (vt - b[4]), ry: nry + Math.PI / 2, rz: Math.PI / 2, tag: D.tag }));
      else D.ids.push(D.L.add({ kind, x: mx + tx * (vt + b[3]), y: vy - b[4], z: mz + tz * (vt + b[3]), ry: nry + Math.PI, rx: -Math.PI / 2, tag: D.tag }));
      u += wid + D.r(0.08, 0.2);
    }
    return;
  }
}
function camp(c: Ctx, seed: number) {
  const G = anyG(c.g), cp = G.guide?.camp as { root: THREE.Object3D; fire: THREE.Vector3; seat: THREE.Vector3 } | undefined;
  if (!cp) return false;
  const D = new Dresser(c.L, 'site:camp', seed * 17 + 3);
  const root = cp.root, probe = prober([root]);
  root.updateMatrixWorld(true);
  const fire = cp.fire.clone().applyMatrix4(root.matrixWorld);
  const cc: Ctx = { ...c, blocked: (x, z, r) => { const R = anyG(c.g).region; return !!R.isWater?.(x, z) || Math.hypot(x - root.position.x, z - root.position.z) > 6.5 + r || c.tree(x, z, r); } };
  // the cookware round the fire: pots, the kettle, pans, mugs and bowls on the warm ground by the stones
  for (let k = 0, n = 0; k < 40 && n < 5; k++) {
    const a = (n / 5) * Math.PI * 2 + D.r(-0.2, 0.2), d = D.r(0.85, 1.2), x = fire.x + Math.cos(a) * d, z = fire.z + Math.sin(a) * d;
    if (ground(cc, D, D.pick(COOK), x, z, D.r(0, 6.28), probe)) n++;
  }
  D.keepDisc(fire.x, fire.z, 1.25);
  const seat = cp.seat.clone().applyMatrix4(root.matrixWorld);
  D.keepDisc(seat.x, seat.z, 0.6);
  // set pieces first: the radio and a lantern by the seat, a bedroll and blanket, lanterns, a drying line
  const toSeat = Math.atan2(fire.x - seat.x, fire.z - seat.z);
  for (const [kind, d, a] of [['ph:lab_radio', 0.75, 1.2], ['ph:Lantern_01', 0.7, -1.1], ['ph:modified_thermos', 0.6, 2.0], ['lp:sleeping_bag_item', 2.2, 2.6], ['lp:blanket', 2.4, -2.5], ['lp:pillow_item', 2.6, 2.9], ['ph:vintage_oil_lamp', 3.2, 1.6], ['ph:Lantern_01', 3.5, -1.8]] as [string, number, number][]) {
    for (let k = 0; k < 6; k++) { const aa = toSeat + Math.PI + a + D.r(-0.3, 0.3), dd = d + D.r(-0.2, 0.4); if (ground(cc, D, kind, seat.x + Math.sin(aa) * dd, seat.z + Math.cos(aa) * dd, aa + D.r(-0.4, 0.4), probe)) break; }
  }
  dryingLine(cc, D, fire.x, fire.z, probe);
  let n = 0;
  // (look3: a few dozen things kept close to the fire, the outskirts left open)
  for (let k = 0; k < 2200 && n < 28; k++) {
    const a = D.r(0, Math.PI * 2), d = D.r(1.4, 4.2), x = fire.x + Math.cos(a) * d, z = fire.z + Math.sin(a) * d;
    const kind = D.chance(0.5) ? D.pick(CAMP_PH) : D.pick(CAMP_LP);
    if (ground(cc, D, kind, x, z, Math.atan2(fire.x - x, fire.z - z) + D.r(-0.5, 0.5), probe)) n++;
  }
  // a chalkboard of survey notes and a couple of photos propped against things near the seat
  const bx = seat.x + (seat.x - fire.x) * 0.9, bz = seat.z + (seat.z - fire.z) * 0.9;
  ground(cc, D, 'ph:standing_chalkboard_01', bx, bz, Math.atan2(fire.x - bx, fire.z - bz), probe);
  for (const p of pics('ph_crew', 'ph_earth', 'ph_ship')) {
    const a = D.r(0, Math.PI * 2), x = fire.x + Math.cos(a) * 2.2, z = fire.z + Math.sin(a) * 2.2;
    const f = D.foot('ph:wooden_crate_01', x, z, 0); if (!f || !D.free(...f)) continue;
    const id = ground(cc, D, 'ph:wooden_crate_01', x, z, Math.atan2(fire.x - x, fire.z - z), probe);
    if (id) {
      const b = kindBox('ph:wooden_crate_01')!, y = c.L.piece(id)!.y + b[1], ry = Math.atan2(fire.x - x, fire.z - z);
      D.put(p, x - Math.sin(ry) * 0.05, y, z - Math.cos(ry) * 0.05, ry, { rx: -0.22 });
      D.put('lp:candle', x + Math.cos(ry) * 0.18, y, z - Math.sin(ry) * 0.18, 0);
    }
  }
  return true;
}

// ------------------------------------------------------------------ the wreck's scrap (pickable)
const SCRAP_PH = SCRAP.filter((k) => k.startsWith('ph:'));
const SCRAP_BIG = SCRAP.filter((k) => { const b = kindBox(k); return k.startsWith('lp:') && b && Math.max(b[0], b[2]) >= 0.18; });
const PANELS = ['lp:sheet_metal', 'lp:steel_plate', 'lp:scrap_metal', 'lp:plank'];
const CARGO_BOX = ['ph:wooden_crate_01', 'ph:wooden_crate_02', 'ph:wooden_military_crate', 'ph:plastic_crate_02', 'ph:ammo_box', 'ph:lab_carton', 'ph:vintage_suitcase'];
const CARGO = [...lpKinds('food', 'store', 'med', 'camp').filter((k) => !/seeds_|kit_/.test(k)), ...ph('can_rusted', 'lab_carton', 'jug_01', 'bleach_bottle', 'cleaner_tin_01')];
function wreck(c: Ctx, seed: number) {
  const w = wreckIn(c.g.world.scene); if (!w || !w.pieces.length) return false;
  const D = new Dresser(c.L, 'site:wreck', seed * 13 + 5);
  const probe = prober([w.layer, w.decor].filter(Boolean) as THREE.Object3D[]);
  for (const p of w.pieces) D.keepDisc(p.x, p.z, p.r + 0.35);
  const cc: Ctx = { ...c, blocked: (x, z, r) => { if (c.g.colony && Math.hypot(x - c.g.colony.pod.x, z - c.g.colony.pod.z) < 3.6 + r) return true; return !!anyG(c.g).region.isWater?.(x, z) || w.at(x, z, r + 0.2) !== null || c.tree(x, z, r); } };
  // the debris field: the strip along the skid where the pieces lie (from the nearest to well past the farthest)
  const sk = w.skid, al = w.pieces.map((p) => (p.x - sk.x) * sk.dirX + (p.z - sk.z) * sk.dirZ), sd = w.pieces.map((p) => -(p.x - sk.x) * sk.dirZ + (p.z - sk.z) * sk.dirX);
  const a0 = Math.min(...al) - 2, a1 = Math.max(...al) + 7, s0 = Math.min(...sd) - 3, s1 = Math.max(...sd) + 3;
  const strip = () => { const a = D.r(a0, a1), sw = D.r(s0, s1) * (1 - 0.35 * Math.abs(a - (a0 + a1) / 2) / ((a1 - a0) / 2)); return [sk.x + sk.dirX * a - sk.dirZ * sw, sk.z + sk.dirZ * a + sk.dirX * sw]; };
  // most of it hard against the hull pieces, the nearest to the pod (where the claw works and the eye goes) the thickest
  const pod = c.g.colony?.pod, wt = w.pieces.map((p) => (1 + p.r) / (1 + (pod ? Math.hypot(p.x - pod.x, p.z - pod.z) : 0) / 3) ** 2), wsum = wt.reduce((q, v) => q + v, 0);
  const around = () => { let t = D.r(0, wsum), i = 0; while (i < wt.length - 1 && (t -= wt[i]) > 0) i++; const p = w.pieces[i], a = D.r(0, Math.PI * 2), d = p.r + 0.15 + 2.6 * D.r(0, 1) ** 1.6; return [p.x + Math.cos(a) * d, p.z + Math.sin(a) * d]; };
  const near = () => (D.chance(0.82) ? around() : strip());
  // scorch on the ground first (decals under the debris): flat, on level ground only
  for (let k = 0, n = 0; k < 60 && n < 6; k++) {
    const [x, z] = near(), sz = D.r(2.2, 3.6), h = 0.46 * sz / 2;
    const hs = [c.gy(x - h, z - h), c.gy(x + h, z - h), c.gy(x - h, z + h), c.gy(x + h, z + h), c.gy(x, z)];
    if (Math.max(...hs) - Math.min(...hs) > 0.05 || cc.blocked(x, z, h)) continue;
    const ry = D.r(0, 6.28);
    c.L.add({ kind: 'pic:scorch', x: x - Math.sin(ry) * -h, y: Math.max(...hs) + 0.012, z: z - Math.cos(ry) * -h, ry, rx: -Math.PI / 2, s: sz, tag: D.tag, lod: 1 });
    n++;
  }
  // torn hull panels, big, tipped on the rubble
  for (let k = 0, n = 0; k < 900 && n < 16; k++) {
    const [x, z] = near(), kind = D.pick(PANELS), rx = D.r(0.06, 0.3) * (D.chance(0.5) ? 1 : -1);
    if (ground(cc, D, kind, x, z, D.r(0, 6.28), probe, { pick: { ...pickOf(kind), n: 2 }, s: D.r(2.4, 3.6), rx })) n++;
  }
  // spilled cargo: a crate and what fell out of it, fanned out
  for (let k = 0, n = 0; k < 120 && n < 5; k++) {
    const [x, z] = near(), kind = D.pick(CARGO_BOX), ry = D.r(0, 6.28);
    if (!ground(cc, D, kind, x, z, ry, probe, { pick: pickOf(kind) })) continue;
    n++;
    for (let j = 0, m = 0; j < 30 && m < 2; j++) {
      const a = ry + D.r(-0.9, 0.9), d = D.r(0.4, 1.6), it = D.pick(CARGO);
      if (ground(cc, D, it, x + Math.sin(a) * d, z + Math.cos(a) * d, D.r(0, 6.28), probe, { pick: pickOf(it) })) m++;
    }
  }
  let n = 0;
  // (look3: about a third of what it was, nearly all of it against the hull)
  for (let k = 0; k < 9000 && n < 90; k++) {
    // packed against the hull first; once the ring there is full, the rest spills down the skid
    const [x, z] = k < 6000 ? around() : near();
    const kind = D.chance(0.55) ? D.pick(SCRAP_PH) : D.pick(SCRAP_BIG);
    if (ground(cc, D, kind, x, z, D.r(0, 6.28), probe, { pick: pickOf(kind), ...(kind.startsWith('lp:') ? { s: /wire|cable|hose|harness/.test(kind) ? 2.4 : 2 } : {}) })) n++;
  }
  return true;
}

// ------------------------------------------------------------------ machines outside rooms
const OILS = [...ph('can_rusted', 'cleaner_tin_01', 'lubricant_spray', 'multi_cleaner_5_litre', 'lab_toolbox', 'plastic_jerrycan', 'spray_paint_bottles', 'Drill_01', 'pipe_wrench', 'brass_blowtorch', 'lab_gas_tank'), ...lpKinds('hardware', 'tool', 'scrap')];
export function machineSurrounds(c: Ctx, b: import('../factory/factory').FBuilding, seed: number) {
  const tag = 'mach:' + b.cx + ',' + b.cz;
  c.L.removeTag(tag);
  const rooms = roomsOf(c.g);
  if (rooms?.set.list.some((r) => r.contains(b.x, b.z))) return;
  const D = new Dresser(c.L, tag, seed + b.cx * 92821 + b.cz * 68917);
  D.keep(b.cx - 0.05, b.cz - 0.05, b.cx + b.fw + 0.05, b.cz + b.fd + 0.05);
  const ws = workSpot(b, 0.5); if (ws) D.keepDisc(ws.x, ws.z, 1.0);
  for (const a of ['in0', 'in1', 'out']) { const p = glbAnchor(b, a); if (p) D.keepDisc(p.x, p.z, 0.8); }
  const [fx, fz] = b.fwd; D.keepDisc(b.x + fx * (b.fd / 2 + 0.8), b.z + fz * (b.fd / 2 + 0.8), 1.0);
  const cc: Ctx = { ...c, blocked: (x, z, r) => c.blocked(x, z, r, b) };
  const n = Math.min(3, 1 + Math.round((b.fw + b.fd) / 4));
  for (let k = 0, m = 0; k < n * 10 && m < n; k++) {
    const side = Math.floor(D.r(0, 4)), t = D.r(0, 1), off = D.r(0.25, 0.75);
    const x = side === 0 ? b.cx - off : side === 1 ? b.cx + b.fw + off : b.cx + t * b.fw, z = side === 2 ? b.cz - off : side === 3 ? b.cz + b.fd + off : b.cz + t * b.fd;
    if (ground(cc, D, D.pick(OILS), x, z, D.r(0, 6.28))) m++;
  }
}

// ------------------------------------------------------------------ trails
function trails(c: Ctx, seed: number, out: [number, number][]) {
  const col = c.g.colony; if (!col) return;
  const G = anyG(c.g), D = new Dresser(c.L, 'site:trail', seed * 7 + 11), N = G.region.N as number;
  const ends: [number, number][] = [];
  const cp = G.guide?.camp?.root as THREE.Object3D | undefined; if (cp) ends.push([cp.position.x, cp.position.z]);
  const w = wreckIn(c.g.world.scene); if (w?.pieces.length) { const far = w.pieces.reduce((a, p) => (Math.hypot(p.x - col.pod.x, p.z - col.pod.z) > Math.hypot(a.x - col.pod.x, a.z - col.pod.z) ? p : a)); ends.push([far.x, far.z]); }
  for (let k = 0; k < 3; k++) { const a = D.r(0, Math.PI * 2), d = D.r(38, 58); ends.push([Math.max(6, Math.min(N - 6, col.pod.x + Math.cos(a) * d)), Math.max(6, Math.min(N - 6, col.pod.z + Math.sin(a) * d))]); }
  for (const [ex, ez] of ends) {
    const L = Math.hypot(ex - col.pod.x, ez - col.pod.z); if (L < 8) continue;
    const ux = (ex - col.pod.x) / L, uz = (ez - col.pod.z) / L;
    for (let s = 6, i = 0; s < L - 1.5; s += D.r(6, 10), i++) {
      const wob = Math.sin(s * 0.21 + seed) * 1.4, x = col.pod.x + ux * s - uz * wob, z = col.pod.z + uz * s + ux * wob;
      out.push([x, z]);
      if (i % 2) continue;
      const side = D.chance(0.5) ? 1 : -1, mx = x - uz * side * 1.3, mz = z + ux * side * 1.3;
      if (D.chance(0.45)) cairn(c, D, mx, mz);
      else stake(c, D, mx, mz);
      if (D.chance(0.15)) { const kind = D.pick(GEAR); ground(c, D, kind, x + D.r(-1.2, 1.2), z + D.r(-1.2, 1.2), D.r(0, 6.28), undefined, { pick: pickOf(kind) }); }
    }
  }
}
/** a cairn: five to seven stones, big to small, stacked */
function cairn(c: Ctx, D: Dresser, x: number, z: number) {
  const f: [number, number, number, number] = [x - 0.4, z - 0.4, x + 0.4, z + 0.4];
  if (c.blocked(x, z, 0.4) || !D.free(...f)) return;
  const y0 = Math.min(c.gy(x - 0.3, z - 0.3), c.gy(x + 0.3, z - 0.3), c.gy(x - 0.3, z + 0.3), c.gy(x + 0.3, z + 0.3));
  if (Math.max(c.gy(x - 0.3, z - 0.3), c.gy(x + 0.3, z + 0.3)) - y0 > 0.15) return;
  D.take(...f);
  const b = kindBox('lp:stone'); if (!b) return;
  let y = y0;
  const n = 5 + Math.floor(D.r(0, 3));
  for (let i = 0; i < n; i++) {
    const s = 4.2 - i * 0.5 + D.r(-0.3, 0.3);
    if (i < 2) for (let j = 0; j < 3; j++) { const a = j * 2.1 + i; D.put('lp:stone', x + Math.cos(a) * 0.1 * s * (i ? 0.6 : 1), y, z + Math.sin(a) * 0.1 * s * (i ? 0.6 : 1), D.r(0, 6.28), { s }); }
    else D.put('lp:stone', x + D.r(-0.02, 0.02), y, z + D.r(-0.02, 0.02), D.r(0, 6.28), { s });
    y += b[1] * s * 0.72;
  }
}
/** a survey stake: a pipe driven in, a glowstick taped on, a rag tied round it */
function stake(c: Ctx, D: Dresser, x: number, z: number) {
  if (c.blocked(x, z, 0.3) || !D.free(x - 0.2, z - 0.2, x + 0.2, z + 0.2)) return;
  D.take(x - 0.2, z - 0.2, x + 0.2, z + 0.2);
  const y = c.gy(x, z), ry = D.r(0, 6.28), pb = kindBox('lp:pipe');
  if (!pb) return;
  // the pipe lies along x: stood up, sunk 15 cm
  D.L.add({ kind: 'lp:pipe', x, y: y - 0.15 + pb[0] / 2, z, ry, rz: Math.PI / 2 + D.r(-0.06, 0.06), tag: D.tag, lod: 1 });
  const top = y - 0.15 + pb[0];
  D.L.add({ kind: 'lp:glowstick', x: x + Math.cos(ry) * 0.035, y: top - 0.22, z: z - Math.sin(ry) * 0.035, ry, rz: Math.PI / 2, tag: D.tag });
  D.L.add({ kind: 'lp:duct_tape', x, y: top - 0.32, z, ry, s: 0.55, tag: D.tag });
  if (D.chance(0.6)) D.L.add({ kind: 'lp:cloth_strips', x, y: top - 0.05, z, ry, rx: 0.3, tag: D.tag });
}

/** dress every fixed site; returns the trail points (for the QA camera) */
export function dressSites(g: Game, L: DecoLayer, seed: number): { trails: [number, number][]; camp: boolean; wreck: boolean } {
  const c = ctxOf(g, L);
  const t: [number, number][] = [];
  let okCamp = false, okWreck = false;
  try { okWreck = wreck(c, seed); } catch (e) { console.warn('deco wreck', e); }
  try { okCamp = camp(c, seed); } catch (e) { console.warn('deco camp', e); }
  try { podYard(c, seed); } catch (e) { console.warn('deco pod yard', e); }
  try { trails(c, seed, t); } catch (e) { console.warn('deco trails', e); }
  return { trails: t, camp: okCamp, wreck: okWreck };
}
export { ctxOf };
export type { At };
