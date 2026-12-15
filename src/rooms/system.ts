// The rooms system in the game (installed by game.ts's system loader): one RoomSet per region, its stage renderer in
// the world scene, stage / enclosure events on the game's bus, and its own save (format v9) beside the colony's.
//
//   const R = roomsOf(game)                          { set, view, place, siteWhy, blockers, groundY, save } or null
//   R.place(outline, 'plank', { openings })          a new room on ground cut and filled level under it and a metre
//                                                    round it (null where R.siteWhy says no)
//   R.siteWhy(outline)                               water, slope, the pod, structures, the wreck, the chute, Teo's
//                                                    camp, trees, bedrock / ore seams / crystals, other rooms, then
//                                                    R.blockers (other systems' checks). Loose rocks (boulders, slabs,
//                                                    pebbles, logs, stumps) do not block: place() shifts them and piles
//                                                    their stone (rock_<mat>, gravel, wood) outside the wall
//   game.on('room-site-cleared', { items })          a site's loose rocks were shifted ([{ id, n }] piled for the drones)
//   game.on('room-stage', ({ room, stage, prev }))   a shell moved to a new stage ('footings' .. 'finish', 'done')
//   game.on('room-enclosed', room)                   walls, roof and door: it is a room now
//   game.on('room-removed', { room, refund })        demolished; the refund items are for the caller to drop
//   game.on('room-piece', { room, sub })             a member slid into place (sound / dust hook)
//   game.on('room-delivered', { room, item, n })     a load reached a room's stockpile
//   R.supply                                         the pod's drones deliver and lay (rooms/supply.ts: the hauler API)
//   R.matOk(mat) / R.matWhy(mat)                     shell materials the colony may build with (the PATH's room:<mat>)
//   R.openingOk('door' | 'window' | 'port')          openings the colony may fit (opening:<kind>; ports come with rooms)
//   R.check(defId, pos)                              the inside rule over every room (indoor machines need a finished one)
//   R.demolish(room)                                 take it down: 75% of what was laid comes back as items on the ground
//   R.cutaway(id, on) / R.cutK(id)                   the cutaway (roof 15%, near walls 1 m); zooming in on a room cuts it too
//   (juice.ts)                                       a tok per member laid; on completion dust, the roof settles, hammer and
//                                                    bell, and "WORKSHOP ✓" pops (no camera shake)
//   R.contentSources.push(() => Content[])           more things that furnish rooms (factory buildings are read already)
import * as THREE from 'three';
import type { Game } from '../game/game';
import { RoomSet, type Room, type RoomsSave } from './rooms';
import { RoomsView } from './render/view';
import { wreckIn } from '../models/debris';
import { boundsOf, cellsOf, inside, type Outline } from './grid';
import { B } from '../world/blockTex';
import { installJuice } from './juice';
import type { ShellMatId, FloorId } from './materials';
import type { Opening, OpeningKind, Cost } from './shell';
import type { Content } from './classify';
import type { PlacePos, PlaceCheck } from './rooms';
import { SHELL_MATS } from './materials';
import { RoomSupply } from './supply';
import { RUN_KINDS } from '../logistics/catalog';
import { ITEMS } from '../factory/items';
import type { RockPiece } from '../world/region';
import { kickDust } from '../juice/dust';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const clamp01 = (v: number) => clamp(v, 0, 1);

export interface RoomsSystem {
  set: RoomSet; view: RoomsView;
  /** add a room on ground cut and filled level under it (and a metre of apron round it, so the walls stand on flat
   *  ground; the factory levels a machine's footprint the same way). null when siteWhy(o) says no */
  place(o: Outline, mat: ShellMatId, opts?: { floor?: FloorId | null; openings?: Opening[] }): Room | null;
  /** why a room cannot go on this ground (water, too steep, the pod, a structure, the wreck or chute, Teo's camp,
   *  trees, another room, the blockers), or null; the ROOM tool shows it while dragging. Placing clears the small
   *  plants under the outline */
  siteWhy(o: Outline): string | null;
  /** every reason siteWhy would give, not just the first (a tooltip; QA) */
  siteReasons(o: Outline): string[];
  /** more reasons a room cannot go somewhere, from other systems (a machine footprint, a field): push a check that
   *  returns why, or null */
  blockers: ((o: Outline) => string | null)[];
  /** the level a room on this outline would stand at (the mean of the ground under it: as much cut as fill) */
  groundY(o: Outline): number;
  save(): void;
  supply: RoomSupply;
  /** a shell material the colony may build with now, and why not */
  matOk(mat: ShellMatId): boolean;
  matWhy(mat: ShellMatId): string | null;
  /** an opening the colony may fit now */
  openingOk(kind: OpeningKind): boolean;
  /** the inside rule (RoomSet.canPlaceInside) */
  check(defId: string, pos: PlacePos): PlaceCheck;
  /** take a room down: its refund (75% of what was laid, all unlaid stock) is dropped as items round it */
  demolish(r: Room): Cost | null;
  /** pin a room's cutaway on or off (null: let the camera decide again) */
  cutaway(id: number, on: boolean | null): void;
  cutK(id: number): number;
  /** more furnishing (beds, troughs that are not factory buildings): each returns world-placed contents */
  contentSources: (() => Content[])[];
  /** read every room's contents now (they are re-read twice a game second anyway) */
  syncContents(): void;
}
/** a feature on the PATH (research/path.ts), when it is installed: has(feature) */
const pathOf = (g: Game) => ((g as unknown as { path?: { has(f: string): boolean } }).path ?? null);
/** the unlocks before the PATH is in: plank from the start, brick at CI 1, sheet iron CI 4, concrete CI 5, steel at 2 h */
const MAT_TIER: Record<ShellMatId, number> = { plank: 0, brick: 1, sheet_iron: 4, concrete: 5, steel: 6 };
const SYS = new WeakMap<object, RoomsSystem>();
export const roomsOf = (g: Game): RoomsSystem | null => SYS.get(g) ?? null;
const keyOf = (g: Game) => `oddworld.rooms.${g.opts.seed}`;
/** the most the ground may fall across a room: it is cut and filled level (a machine's footprint allows 1.8 m) */
const MAX_STEP = 1.6;
/** the apron levelled round a room's walls (metres; whole cells) */
const APRON = 1;
/** plants cleared this far round the outline (the builders' yard: the batter boards, the stockpile, the eaves' drip
 *  line); a tree trunk this close blocks it (its crown would sit in the roof) */
const CLEAR_PAD = 1.4, TREE_PAD = 1.2;
/** the pod (2.7 m hull), its ramp and its arms' swing keep this clear of any room */
const POD_CLEAR = 5;
/** the crash furrow behind the pod (models/debris.ts): from, to (metres along the skid) and its half width with the clods */
const FURROW = [-1.5, -10.5, 2] as const;
/** Teo's camp: its trampled floor, tent and fire keep this clear round the camp's centre */
const CAMP_R = 4.8;
/** the distance from a point to an outline's floor (0 inside) */
const distTo = (o: Outline, x: number, z: number) =>
  Math.min(...o.rects.map((r) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.z - z, 0, z - r.z - r.d))));

export function install(g: Game) {
  let set = new RoomSet();
  if (g.opts.resumeColony) {
    try { const s = localStorage.getItem(keyOf(g)); if (s) set = RoomSet.restore(JSON.parse(s) as RoomsSave); } catch { /* storage off or an old save */ }
  }
  const view = new RoomsView(g.world.scene, set);
  view.onPiece = (room, sub) => g.emit('room-piece', { room, sub });
  // door leaves swing open for the creatures and drones that come close (render/view.ts)
  view.movers = () => [...g.world.creatures.filter((c) => !c.dead), ...(g.colony?.drones ?? [])];
  set.onStage = (room, stage, prev) => g.emit('room-stage', { room, stage, prev });
  set.onEnclosed = (room) => g.emit('room-enclosed', room);
  set.onRemoved = (room, refund) => g.emit('room-removed', { room, refund });
  const probes = (o: Outline) => {
    const b = boundsOf(o);
    return [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1], [b.cx, b.cz]];
  };
  // the ground under the outline, cell by cell (the terrain's own 1 m columns)
  const cellHs = (o: Outline) => [...cellsOf(o)].map((c) => { const [x, z] = c.split(',').map(Number); return g.region.cellH(x, z); });
  const groundY = (o: Outline) => { const hs = cellHs(o); return Math.max(g.region.water + 0.05, hs.reduce((a, h) => a + h, 0) / Math.max(1, hs.length)); };
  /** cut and fill the outline's cells and a metre of apron round them to the room's level; the floor is packed soil.
   *  The apron leaves alone the cells where a machine, a belt, a site or another room stands */
  const level = (o: Outline, y: number) => {
    const R = g.region, N = R.N, f = g.factory, b = boundsOf(o);
    for (let z = b.z0 - APRON; z < b.z1 + APRON; z++) for (let x = b.x0 - APRON; x < b.x1 + APRON; x++) {
      if (x < 0 || z < 0 || x >= N || z >= N || distTo(o, x + 0.5, z + 0.5) > APRON) continue;
      const k = z * N + x, own = inside(o, x + 0.5, z + 0.5);
      if (!own && ((f && f.grid[k] !== 0) || set.list.some((r) => r.outline !== o && inside(r.outline, x + 0.5, z + 0.5)))) continue;
      if (own && R.b[k] !== B.ORE && R.b[k] !== B.CRYSTAL && R.b[k] !== B.ROCK) R.b[k] = B.SOIL;
      if (Math.abs(R.h[k] - y) > 1e-3 || own) { R.h[k] = y; R.dirty.add(k); }
    }
    if (!R.dirty.size) return;
    g.world.terrain.flushDirty();
    g.world.flora.reseat(b.cx, b.cz, Math.hypot(b.w, b.d) / 2 + APRON + 1.5);
  };
  // the plants under (and right round) an outline: trees stand in the way until they are felled; the rest is cleared
  // when the room is staked out, so nothing grows up through the floor or the walls
  const plantsUnder = (o: Outline, pad: number, fn: (i: number, tree: boolean) => void) => {
    const F = g.world.flora;
    for (const r of o.rects) {
      F.near(r.x + r.w / 2, r.z + r.d / 2, Math.hypot(r.w, r.d) / 2 + pad + 0.5, (i) => {
        if (F.bio[i] <= 0.02 || distTo(o, F.x[i], F.z[i]) > pad) return;
        fn(i, !!F.species[F.sp[i]]?.tree);
      });
    }
  };
  // the parachute draped where it fell (game/podCore.ts 'pod-chute', world-space cloth): its ground points, read once
  let chuteMesh: THREE.Mesh | null = null, chutePts: Float32Array | null = null;
  const chute = () => {
    if (chuteMesh && !chuteMesh.parent) chuteMesh = chutePts = null;
    if (chutePts) return chutePts;
    const m = g.world.scene.getObjectByName('pod-chute') as THREE.Mesh | undefined;
    const pos = m?.geometry?.attributes.position as THREE.BufferAttribute | undefined;
    if (!m || !pos) return null;
    m.updateMatrixWorld();
    const v = new THREE.Vector3(), out = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); out[i * 2] = v.x; out[i * 2 + 1] = v.z; }
    chuteMesh = m;
    return (chutePts = out);
  };
  const onChute = (o: Outline) => {
    const pts = chute();
    if (!pts) return false;
    const b = boundsOf(o), pad = 0.4;
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i], z = pts[i + 1];
      if (x < b.x0 - pad || x > b.x1 + pad || z < b.z0 - pad || z > b.z1 + pad) continue;
      if (distTo(o, x, z) < pad) return true;
    }
    return false;
  };
  // scene objects that own a patch of ground (cached by name): Teo's camp (social/camp.ts, a 4 m trampled floor)
  const named = new Map<string, THREE.Object3D | null>();
  const sceneObj = (name: string) => {
    let o = named.get(name) ?? null;
    if (!o || !o.parent) { o = g.world.scene.getObjectByName(name) ?? null; named.set(name, o); }
    return o;
  };
  // the loose stone on a site (a boulder, a slab, pebbles, a fallen log, a stump): the builders shift it when the room
  // is staked out, and it is not lost: it lies in a pile by the wall as building stone (or wood) for the drones to fly
  // home. Bedrock outcrops, ore seams and crystals cannot be shifted: they block the site with their reason
  const ROCK_ITEM = ['rock_granite', 'rock_sandstone', 'rock_basalt', 'rock_limestone', 'wood', 'rock_slate', 'gravel'];
  const rocksOn = (o: Outline) => {
    const b = boundsOf(o), loose: RockPiece[] = [];
    let block: string | null = null;
    for (const p of g.region.rocks) {
      const ext = Math.max(p.sx, p.sz);
      if (p.x < b.x0 - ext - 1 || p.x > b.x1 + ext + 1 || p.z < b.z0 - ext - 1 || p.z > b.z1 + ext + 1) continue;
      if (p.kind === 'floater' || distTo(o, p.x, p.z) > ext * 0.8 + 0.25) continue;
      const small = ext <= 2.4 && p.sy <= 2.2;
      if (small && (p.kind === 'pebble' || p.kind === 'river' || p.kind === 'boulder' || p.kind === 'slab' || p.kind === 'log' || p.kind === 'stump')) { loose.push(p); continue; }
      block ??= p.kind === 'node' ? 'An ore seam is in the way: mine it out first'
        : p.kind === 'crystal' ? 'A crystal outcrop is in the way'
        : p.kind === 'boulder' || p.kind === 'slab' ? 'A boulder too big to shift is in the way'
        : 'A rock outcrop is in the way';
    }
    return { loose, block };
  };
  /** what a loose rock yields: building stone by its size (pebbles and river stones are gravel), logs and stumps wood */
  const rockYield = (p: RockPiece): [string, number] => {
    const vol = p.sx * p.sy * p.sz;
    if (p.kind === 'log' || p.kind === 'stump' || (p.mat as number) === 4) return ['wood', Math.max(1, Math.round(clamp01(vol / 2) * 6))];
    if (p.kind === 'pebble' || p.kind === 'river') return ['gravel', Math.max(1, Math.round(vol * 8))];
    const id = ROCK_ITEM[p.mat as number] ?? 'gravel';
    return [ITEMS[id as keyof typeof ITEMS] ? id : 'gravel', Math.max(2, Math.min(40, Math.round(vol * 4)))];
  };
  /** shift the loose rocks off a site: each goes in a puff of grit, its stone piled outside the nearest wall */
  const clearRocks = (o: Outline, y: number, yieldItems: boolean) => {
    const T = g.world.terrain as unknown as { rocks?: { take?(p: RockPiece): boolean } };
    if (!T.rocks?.take) return;
    const b = boundsOf(o), piles = new Map<string, { id: string; n: number; x: number; z: number }>();
    const salv = (g.colony as unknown as { salvage?: { nearRocks?: RockPiece[] } } | null)?.salvage;
    for (const p of rocksOn(o).loose) {
      if (!T.rocks.take(p)) continue;
      if (salv?.nearRocks) { const k = salv.nearRocks.indexOf(p); if (k >= 0) salv.nearRocks.splice(k, 1); }
      if (!yieldItems) continue;
      const [id, n] = rockYield(p);
      // the pile stands 1.2 m outside the wall nearest the rock (the drones lift it from there)
      const dx = Math.min(p.x - b.x0, b.x1 - p.x), dz = Math.min(p.z - b.z0, b.z1 - p.z);
      const px = dx < dz ? (p.x - b.x0 < b.x1 - p.x ? b.x0 - 1.2 : b.x1 + 1.2) : clamp(p.x, b.x0 + 0.6, b.x1 - 0.6);
      const pz = dx < dz ? clamp(p.z, b.z0 + 0.6, b.z1 - 0.6) : (p.z - b.z0 < b.z1 - p.z ? b.z0 - 1.2 : b.z1 + 1.2);
      const key = id + ':' + Math.round(px / 2) + ':' + Math.round(pz / 2), q = piles.get(key);
      if (q) q.n += n; else piles.set(key, { id, n, x: px, z: pz });
      try { g.fx.burst(p.x, y + Math.min(1, p.sy * 0.5), p.z, 6 + Math.min(10, Math.round(p.sx * 4)), 0x8c8478, { speed: 1.4, up: 1.6, size: 3, life: 0.7, grav: 7 }); } catch { /* no fx */ }
    }
    for (const q of piles.values()) supply.dropLitter(q.id, q.n, q.x, q.z);
    if (piles.size) g.emit('room-site-cleared' as never, { items: [...piles.values()].map((q) => ({ id: q.id, n: q.n })) } as never);
  };
  const clearPlants = (o: Outline) => {
    // collected first: remove() takes the plant out of the cell list near() is walking
    const cut: number[] = [];
    plantsUnder(o, CLEAR_PAD, (i, tree) => { if (!tree) cut.push(i); });
    for (const i of cut) g.world.flora.remove(i);
  };
  // every reason a room cannot go on this ground, cheapest first; `all` false stops at the first
  const site = (o: Outline, all: boolean): string[] => {
    const out: string[] = [];
    const no = (why: string | null | false | undefined) => { if (why) out.push(why); return !all && out.length > 0; };
    const hs = cellHs(o);
    if (no(probes(o).some(([x, z]) => g.region.isWater(x, z)) && 'Not on water')) return out;
    if (no(Math.max(...hs) - Math.min(...hs) > MAX_STEP && 'Too steep here: the slope is over 1.6 m')) return out;
    const c = g.colony;
    if (no(c && distTo(o, c.pod.x, c.pod.z) < POD_CLEAR && 'Too close to the pod')) return out;
    if (no(c?.structures.some((s) => distTo(o, s.x, s.z) < s.radius + 0.4) && 'A structure is in the way')) return out;
    // the crash site: salvage still lying there, and the furrow the pod ploughed (heaped clods either side)
    const w = wreckIn(g.world.scene);
    if (w) {
      if (no(w.pieces.some((p) => !p.taken && !p.held && distTo(o, p.x, p.z) < p.r + 0.4) && 'Wreckage in the way: salvage it first')) return out;
      const k = w.skid;
      let furrow = false;
      for (let a = FURROW[0]; a >= FURROW[1] && !furrow; a -= 0.5) furrow = distTo(o, k.x + k.dirX * a, k.z + k.dirZ * a) < FURROW[2];
      if (no(furrow && 'On the crash furrow')) return out;
    }
    if (no(onChute(o) && 'The parachute is in the way')) return out;
    const camp = sceneObj('guide-camp');
    // (once Teo is dead his camp is the Memorial's ground: a room may stand round his grave beside it)
    const teoGone = !!(g as unknown as { path?: { done?(k: string): boolean } }).path?.done?.('teo_dies');
    if (no(camp && !teoGone && distTo(o, camp.position.x, camp.position.z) < CAMP_R && "Too close to Teo's camp")) return out;
    let tree = false;
    plantsUnder(o, TREE_PAD, (_i, t) => { tree ||= t; });
    if (no(tree && 'Trees in the way: fell them first')) return out;
    if (no(rocksOn(o).block)) return out;
    if (no(set.why(o))) return out;
    for (const f of sys.blockers) if (no(f(o))) return out;
    return out;
  };
  const siteWhy = (o: Outline) => site(o, false)[0] ?? null;
  // a loaded colony: the ground under its rooms is levelled again (the terrain is regenerated from the seed)
  for (const r of set.list) { level(r.outline, r.y); clearPlants(r.outline); clearRocks(r.outline, r.y, false); }
  const save = () => { try { localStorage.setItem(keyOf(g), JSON.stringify(set.snapshot())); } catch { /* storage off */ } };
  const unlockAll = () => /[?&]unlockall\b/.test(location.search);
  const ciTier = () => { const p = (g as unknown as { path?: { tier?: number } }).path; return p?.tier ?? 0; };
  const matWhy = (mat: ShellMatId): string | null => {
    if (unlockAll()) return null;
    const p = pathOf(g);
    if (p) return p.has('room:' + mat) || (mat === 'plank' && p.has('room')) ? null : `Unlocks at ${SHELL_MATS[mat].unlock}`;
    if (MAT_TIER[mat] === 0) return null;
    if (MAT_TIER[mat] <= 5) return ciTier() >= MAT_TIER[mat] ? null : `Unlocks at ${SHELL_MATS[mat].unlock}`;
    return ((g as unknown as { run: { time?: number } }).run.time ?? 0) >= 7200 ? null : `Unlocks ${SHELL_MATS[mat].unlock}`;
  };
  const supply = new RoomSupply(g, set);
  const sys: RoomsSystem = {
    set, view, groundY, save, siteWhy, blockers: [], supply, contentSources: [], syncContents: () => syncContents(),
    siteReasons: (o) => site(o, true),
    place(o, mat, opts = {}) {
      if (siteWhy(o)) return null;
      const r = set.add(o, mat, { ...opts, y: groundY(o) });
      if (r) { clearPlants(r.outline); clearRocks(r.outline, r.y, true); level(r.outline, r.y); }
      return r;
    },
    matWhy, matOk: (m) => !matWhy(m),
    openingOk(kind) {
      if (kind === 'port' || unlockAll()) return true;
      const p = pathOf(g);
      return p ? p.has('opening:' + kind) : kind === 'door' || ciTier() >= 1;
    },
    check: (defId, pos) => set.canPlaceInside(defId, pos),
    demolish(r) {
      if (!set.byId(r.id)) return null;
      supply.roomGone(r);
      const refund = set.remove(r.id);
      if (!refund) return null;
      // the refund lies where the room stood, a pile per item; the pod's drones fly the piles to the stores
      const b = boundsOf(r.outline), ids = Object.keys(refund).filter((id) => refund[id] > 0);
      ids.forEach((id, k) => {
        const a = (k / Math.max(1, ids.length)) * Math.PI * 2 + 0.4, rr = Math.min(b.w, b.d) * 0.25;
        const x = b.cx + Math.cos(a) * rr, z = b.cz + Math.sin(a) * rr;
        supply.dropLitter(id, refund[id], x, z, r.y);
      });
      // a room coming down is dust along every wall (no camera shake: V9 4 keeps it for the heavy machines, blasts,
      // titans and the storm)
      for (const seg of r.shell.plan.segs) if (seg.i % 2 === 0) kickDust(g, seg.mx, r.y + 0.3, seg.mz, 4, { rx: 0.3, speed: 1.2, up: 0.7, size: 3.2, life: 1 });
      save();
      return refund;
    },
    cutaway: (id, on) => { if (on === null) cutPin.delete(id); else { cutPin.set(id, on); view.cutaway(id, on); } },
    cutK: (id) => view.cutK(id),
  };
  /** cutaways asked for (build mode's selection, QA); the rest follow the camera: zoomed in on a room, it opens */
  const cutPin = new Map<number, boolean>();
  const autoCut = () => {
    const cam = g.cam as unknown as { dist: number };
    const gp = cam.dist < 16 ? g.groundAt(innerWidth / 2, innerHeight / 2) : null;
    const under = gp ? set.at(gp.x, gp.z) : null;
    for (const r of set.list) view.cutaway(r.id, cutPin.get(r.id) ?? (r === under && r.done));
  };
  // a room's contents: the factory's machines standing in it (and whatever other systems furnish it with)
  const syncContents = () => {
    const f = g.factory; if (!f || !set.list.length) return;
    const all: Content[] = [];
    for (const b of f.buildings) {
      if (b.dead || RUN_KINDS.has(b.kind) || b.kind === 'field' || b.def.hidden) continue;
      all.push({ defId: b.kind, x: b.x, z: b.z, w: b.fw, d: b.fd, rot: b.r, id: b.id });
    }
    for (const src of sys.contentSources) { try { all.push(...src()); } catch { /* a source failed: skip it */ } }
    for (const r of set.list) r.contents = [];
    for (const c of all) set.addContent(c);
  };
  // the inside rule also stops a room going up over a machine, a site or a field that stands in the way
  sys.blockers.push((o) => {
    const f = g.factory; if (!f) return null;
    for (const rc of o.rects) for (let z = rc.z; z < rc.z + rc.d; z++) for (let x = rc.x; x < rc.x + rc.w; x++) {
      if (x < 0 || z < 0 || x >= f.N || z >= f.N) continue;
      const k = f.grid[z * f.N + x];
      if (k < 0) return 'A construction site is in the way';
      if (k > 0) {
        const b = f.at(x, z);
        if (b && (RUN_KINDS.has(b.kind) || b.kind === 'field')) return `A ${b.def.name.toLowerCase()} runs through it`;
      }
    }
    return null;
  });
  SYS.set(g, sys);
  (g as unknown as { rooms: RoomsSystem }).rooms = sys;
  installJuice(g, sys);
  // the floor: the ground cover inside a room (grass, clover, flowers: the plants were pulled up at the stake-out) is
  // trodden flat and held down, as the packed-soil floor it stands on (rooms near the camera; flora's growth field)
  const tread = () => {
    const field = g.world.flora?.field, t = g.cam.target;
    if (!field) return;
    for (const r of set.list) {
      const b = boundsOf(r.outline);
      if (Math.abs(b.cx - t.x) > 80 || Math.abs(b.cz - t.z) > 80) continue;
      for (const rc of r.outline.rects) for (let z = rc.z; z < rc.z + rc.d; z++) for (let x = rc.x; x < rc.x + rc.w; x++) field.push(x + 0.5, z + 0.5, 0.8, 1);
    }
  };
  let saveT = 30, errs = 0, contT = 0;
  g.update$.push((dt) => {
    try {
      set.tick();
      if ((contT -= dt) <= 0) { contT = 0.5; syncContents(); }
      supply.update(dt);
      autoCut();
      tread();
      view.update();
      saveT -= dt;
      if (saveT <= 0) { saveT = 30; if (set.list.length) save(); }
    } catch (e) { if (errs++ < 3) console.error('rooms', e); }
  });
  addEventListener('pagehide', () => { if (set.list.length) save(); });
}
