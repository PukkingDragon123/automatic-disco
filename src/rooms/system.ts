// The rooms system in the game (installed by game.ts's system loader): one RoomSet per region, its stage renderer in
// the world scene, stage / enclosure events on the game's bus, and its own save (format v9) beside the colony's.
//
//   const R = roomsOf(game)                          { set, view, place, siteWhy, groundY, save } or null
//   R.place(outline, 'plank', { openings })          a new room levelled on the ground (null where R.siteWhy says no)
//   game.on('room-stage', ({ room, stage, prev }))   a shell moved to a new stage ('footings' .. 'finish', 'done')
//   game.on('room-enclosed', room)                   walls, roof and door: it is a room now
//   game.on('room-removed', { room, refund })        demolished; the refund items are for the caller to drop
//   game.on('room-piece', { room, sub })             a member slid into place (sound / dust hook)
import type { Game } from '../game/game';
import { RoomSet, type Room, type RoomsSave } from './rooms';
import { RoomsView } from './render/view';
import { boundsOf, type Outline } from './grid';
import type { ShellMatId, FloorId } from './materials';
import type { Opening } from './shell';

export interface RoomsSystem {
  set: RoomSet; view: RoomsView;
  /** add a room levelled on the ground under it (the high side; the piers reach 0.45 m down to the low side).
   *  null when siteWhy(o) says no */
  place(o: Outline, mat: ShellMatId, opts?: { floor?: FloorId | null; openings?: Opening[] }): Room | null;
  /** why a room cannot go on this ground (overlap, water, too steep), or null; the ROOM tool shows it while dragging */
  siteWhy(o: Outline): string | null;
  /** the level a room on this outline would stand at */
  groundY(o: Outline): number;
  save(): void;
}
const SYS = new WeakMap<object, RoomsSystem>();
export const roomsOf = (g: Game): RoomsSystem | null => SYS.get(g) ?? null;
const keyOf = (g: Game) => `oddworld.rooms.${g.opts.seed}`;
/** the most the ground may fall across a room: the piers reach 0.45 m below the sill */
const MAX_STEP = 0.4;

export function install(g: Game) {
  let set = new RoomSet();
  if (g.opts.resumeColony) {
    try { const s = localStorage.getItem(keyOf(g)); if (s) set = RoomSet.restore(JSON.parse(s) as RoomsSave); } catch { /* storage off or an old save */ }
  }
  const view = new RoomsView(g.world.scene, set);
  view.onPiece = (room, sub) => g.emit('room-piece', { room, sub });
  set.onStage = (room, stage, prev) => g.emit('room-stage', { room, stage, prev });
  set.onEnclosed = (room) => g.emit('room-enclosed', room);
  set.onRemoved = (room, refund) => g.emit('room-removed', { room, refund });
  const probes = (o: Outline) => {
    const b = boundsOf(o);
    return [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1], [b.cx, b.cz]];
  };
  const groundY = (o: Outline) => Math.max(...probes(o).map(([x, z]) => g.region.heightAt(x, z)));
  const siteWhy = (o: Outline) => {
    const hs = probes(o).map(([x, z]) => g.region.heightAt(x, z));
    if (probes(o).some(([x, z]) => g.region.isWater(x, z))) return 'Not on water';
    if (Math.max(...hs) - Math.min(...hs) > MAX_STEP) return 'Too steep here';
    return set.why(o);
  };
  const save = () => { try { localStorage.setItem(keyOf(g), JSON.stringify(set.snapshot())); } catch { /* storage off */ } };
  const sys: RoomsSystem = {
    set, view, groundY, save, siteWhy,
    place(o, mat, opts = {}) { return siteWhy(o) ? null : set.add(o, mat, { ...opts, y: groundY(o) }); },
  };
  SYS.set(g, sys);
  (g as unknown as { rooms: RoomsSystem }).rooms = sys;
  let saveT = 30, errs = 0;
  g.update$.push((dt) => {
    try {
      set.tick();
      view.update();
      saveT -= dt;
      if (saveT <= 0) { saveT = 30; if (set.list.length) save(); }
    } catch (e) { if (errs++ < 3) console.error('rooms', e); }
  });
  addEventListener('pagehide', () => { if (set.list.length) save(); });
}
