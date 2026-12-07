// Rooms (V9.md 2.7): the public API in one place. See each module's header for the details.
//   grid.ts       outlines on the 1 m grid, L/T merges, wall segments, corners
//   materials.ts  the shell materials and floors, builder rates
//   shell.ts      cost, the build plan (5 stages of pieces), the Shell state driven by delivered units, openings
//   classify.ts   room types from contents, the checklist text, the 0-100 score
//   rooms.ts      Room, RoomSet (add / remove / at / canPlaceInside / snapshot / restore)
//   render/*      the stage renderer (RoomsView) and the stand-in shell kits (registerShellKit for Blender kits)
//   system.ts     the game install: roomsOf(game), 'room-stage' / 'room-enclosed' / 'room-removed' / 'room-piece' events
export * from './grid';
export * from './materials';
export * from './shell';
export * from './classify';
export * from './rooms';
import { validateRect, maxSideFor, describeOutline, type Outline } from './grid';
import { quote, costText, type Opening } from './shell';
import { predictScore } from './classify';
import type { ShellMatId, FloorId } from './materials';
import type { RoomSet } from './rooms';

/** the ROOM tool's live readout while dragging: size, bill, build time, predicted score, and why it cannot go (or null) */
export function readout(o: Outline, mat: ShellMatId, opts: { ciTier?: number; floor?: FloorId | null; openings?: Opening[]; rooms?: RoomSet } = {}) {
  const max = maxSideFor(opts.ciTier ?? 0);
  const why = o.rects.map((r) => validateRect(r, max)).find((w) => w) ?? opts.rooms?.why(o) ?? null;
  const q = quote(o, mat, { floor: opts.floor, openings: opts.openings });
  const sc = predictScore(o, mat, opts.floor ?? null);
  return {
    size: describeOutline(o), area: q.area, cost: q.cost, costText: costText(q.cost), seconds: q.seconds, score: sc.total, why,
    text: `${describeOutline(o)}  ${costText(q.cost)}  ${q.seconds.beast} s  score ~${sc.total}`,
  };
}
