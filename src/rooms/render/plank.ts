// The plank shed (stand-in until art-structures' Blender kit): precast pier blocks and a treated mudsill, a stud frame
// (corner posts, studs, noggins, a doubled top plate, a let-in brace, framed openings), lapped weatherboards nailed to
// the studs with corner boards and casings, a board-and-batten roof on rafters, a ledged and braced door.
import * as THREE from 'three';
import { segMatrix, sbox, at, plateEnds, HOLES, R, type ShellKit, type Build, type KitCtx } from './kit';
import { KIT_MATS, site, roofStrip, floorStrip, opening, WALL_H } from './common';
import type { Piece } from '../shell';
import type { Seg } from '../grid';

/** the members' heights (m above the room's floor level) */
export const PLANK = { sill0: 0.05, sill1: 0.15, plate: 2.9, depth: 0.1, stud: 0.05, board: 0.2, expose: 0.17, board0: 0.12, thick: 0.018 };

export const plankKit: ShellKit = {
  mats: KIT_MATS,
  site,
  footing(b, c, p, s) {
    const F = segMatrix(s, c.y), r = new R(p.i, 3);
    const [a0, a1] = plateEnds(s, PLANK.depth);
    if (s.corner0 || s.along % 2 === 0 || s.along === s.sideLen - 1) {
      // a precast pier block under the post, tapered, sunk into the ground
      b.begin(p.i, 0.25);
      const ac = s.corner0 ? 0.05 : 0.025;
      b.g('pad').prism([[ac - 0.13, -0.45], [ac + 0.13, -0.45], [ac + 0.1, PLANK.sill0], [ac - 0.1, PLANK.sill0]], 0.22, at(F, 0, 0, 0.05), b.o('pad', 'x', r.range(0.85, 1.05), [r.range(0, 2), 0]));
      // the anchor strap over the sill
      sbox(b.g('iron'), F, ac - 0.02, ac + 0.02, PLANK.sill0 - 0.02, PLANK.sill1 + 0.005, -0.004, 0.104, b.o('iron', 'y', 0.9), false);
    }
    b.begin(p.i, 0.3);
    sbox(b.g('sill'), F, a0, a1, PLANK.sill0, PLANK.sill1, 0, PLANK.depth, b.o('sill', 'x', r.range(0.8, 0.95), [r.range(0, 3), r.range(0, 1)]));
  },
  frame(b, c, p, s) {
    const F = segMatrix(s, c.y), r = new R(p.i, 4), op = c.openingOn(s.i);
    const [a0, a1] = plateEnds(s, PLANK.depth);
    const stud = (x0: number, x1: number, y0: number, y1: number) => sbox(b.g('stud'), F, x0, x1, y0, y1, 0, PLANK.depth, b.o('stud', 'y', r.range(0.84, 1.06), [r.range(0, 2), r.range(0, 2)]));
    const flat = (x0: number, x1: number, y0: number, y1: number, tint = 1) => sbox(b.g('stud'), F, x0, x1, y0, y1, 0, PLANK.depth, b.o('stud', 'x', tint * r.range(0.84, 1.06), [r.range(0, 2), r.range(0, 2)]));
    // the post at the start: a 100 mm corner post at a corner, else a stud
    b.begin(p.i, 0.5);
    const s0 = s.corner0 ? 0.1 : PLANK.stud;
    stud(0, s0, PLANK.sill1, PLANK.plate);
    const H = op ? HOLES[op] : null;
    // studs: the middle one, or the jambs, header and cripples of an opening
    b.begin(p.i, 0.5);
    if (!H) stud(0.475, 0.525, PLANK.sill1, PLANK.plate);
    else {
      stud(H.a0 - 0.05, H.a0, PLANK.sill1, PLANK.plate);
      stud(H.a1, H.a1 + 0.05, PLANK.sill1, PLANK.plate);
      flat(H.a0 - 0.05, H.a1 + 0.05, H.y1, H.y1 + (op === 'port' ? 0.1 : 0.15), 0.95);
      const top = H.y1 + (op === 'port' ? 0.1 : 0.15);
      if (top < PLANK.plate - 0.1) stud(0.475, 0.525, top, PLANK.plate);
      if (op === 'window') {
        flat(H.a0, H.a1, H.y0 - 0.05, H.y0, 0.95);
        for (const x of [0.3, 0.7]) stud(x - 0.025, x + 0.025, PLANK.sill1, H.y0 - 0.05);
      }
    }
    // noggins at mid height between the studs (not across an opening)
    b.begin(p.i, 0.4);
    const ny = 1.45;
    const span: [number, number][] = !H ? [[s0, 0.475], [0.525, a1]] : op === 'port' ? [[s0, H.a0 - 0.05], [H.a0 - 0.05, H.a1 + 0.05], [H.a1 + 0.05, a1]] : [[s0, H.a0 - 0.05], [H.a1 + 0.05, a1]];
    for (const [x0, x1] of span) if (x1 - x0 > 0.06) flat(x0 + 0.002, x1 - 0.002, ny + (x0 > 0.5 ? 0.06 : 0), ny + 0.1 + (x0 > 0.5 ? 0.06 : 0), 0.92);
    // the doubled top plate
    b.begin(p.i, 0.45);
    flat(a0, a1, PLANK.plate, PLANK.plate + 0.05);
    flat(a0, a1, PLANK.plate + 0.05, WALL_H, 0.95);
    // a let-in brace on the inside face of the first metre of each wall run
    if (!H && s.along === 0 && s.sideLen >= 2) {
      b.begin(p.i, 0.4);
      const ya = PLANK.sill1 + 0.08, yb = PLANK.plate - 0.05, xa = s0 + 0.02, xb = a1 - 0.05;
      const len = Math.hypot(xb - xa, yb - ya), ang = Math.atan2(yb - ya, xb - xa);
      sbox(b.g('stud'), at(F, (xa + xb) / 2, (ya + yb) / 2, PLANK.depth + 0.011, 0, 0, ang), -len / 2, len / 2, -0.045, 0.045, -0.011, 0.011, b.o('stud', 'x', r.range(0.75, 0.9)));
    }
  },
  clad(b, c, p, s) {
    cladPlank(b, c, p, s);
  },
  roof(b, c, p, g) {
    roofStrip(b, c, p, g, 'boards', { rafter: 'stud', deck: 'roofboard', trim: 'trim', gable: 'board', gableStyle: 'boards', gableDepth: [-0.032, -0.012] });
  },
  floor(b, c, p, r) { floorStrip(b, c, p, r); },
  opening(b, c, p, s, kind) {
    opening(b, c, p, s, kind, segMatrix(s, c.y), { wood: true, frameKey: 'trim', zOut: -0.04 });
  },
};

/** lapped weatherboards, bottom up, each nailed at the studs; corner boards and casings last */
function cladPlank(b: Build, c: KitCtx, p: Piece, s: Seg) {
  const F = segMatrix(s, c.y), r = new R(p.i, 5), op = c.openingOn(s.i), H = op ? HOLES[op] : null;
  const ca0 = s.corner0 === 'concave' ? 0.036 : 0, ca1 = 1;
  const n = Math.ceil((WALL_H - PLANK.board0 - PLANK.board) / PLANK.expose) + 1;
  const tilt = Math.atan2(PLANK.thick, PLANK.board);
  const nailsAt = [s.corner0 ? 0.05 : 0.025, ...(H ? [H.a0 - 0.025, H.a1 + 0.025] : [0.5])];
  for (let k = 0; k < n; k++) {
    const yb = PLANK.board0 + k * PLANK.expose, yt = yb + PLANK.board, yc = (yb + yt) / 2;
    // split around an opening (stubs under the casings are left out)
    let runs: [number, number][] = [[ca0, ca1]];
    if (H && yt > H.y0 - 0.02 && yb < H.y1 + 0.02) runs = [[ca0, H.a0], [H.a1, ca1]].filter(([x0, x1]) => x1 - x0 >= 0.12) as [number, number][];
    if (!runs.length) continue;
    b.begin(p.i, 0.4);
    const tint = r.range(0.8, 1.06), off: [number, number] = [r.range(0, 4), 0.125];
    for (const [x0, x1] of runs) {
      const M = at(F, (x0 + x1) / 2, yc, -PLANK.thick, tilt, 0, 0);
      sbox(b.g('board'), M, -(x1 - x0) / 2, (x1 - x0) / 2, -PLANK.board / 2, PLANK.board / 2, -PLANK.thick / 2, PLANK.thick / 2, b.o('board', 'x', tint, off));
      // two nails a board into each stud it crosses, low on the board (through the lap)
      for (const na of nailsAt) if (na > x0 + 0.01 && na < x1 - 0.01) sbox(b.g('nail'), M, na - (x0 + x1) / 2 - 0.007, na - (x0 + x1) / 2 + 0.007, -PLANK.board / 2 + 0.025, -PLANK.board / 2 + 0.039, -PLANK.thick / 2 - 0.003, -PLANK.thick / 2, b.o('nail', 'x', 1, [0, 0], 'z'));
    }
  }
  // corner boards on a convex corner (both faces), a batten in a concave one
  const trim = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, grain: 'x' | 'y' = 'y', tint = 1) => sbox(b.g('trim'), F, x0, x1, y0, y1, z0, z1, b.o('trim', grain, tint * r.range(0.9, 1.04), [r.range(0, 2), r.range(0, 2)]));
  if (s.corner0) {
    b.begin(p.i, 0.35);
    if (s.corner0 === 'convex') { trim(-0.06, 0.1, PLANK.board0 - 0.02, WALL_H, -0.06, -0.036); trim(-0.06, -0.036, PLANK.board0 - 0.02, WALL_H, -0.036, 0.1); }
    else trim(0, 0.036, PLANK.board0, WALL_H, -0.072, -0.036);
  }
  // casings round an opening
  if (H) {
    b.begin(p.i, 0.35);
    if (op === 'door') {
      trim(0, H.a0, PLANK.board0 - 0.02, H.y1 + 0.12, -0.06, -0.036);
      trim(H.a1, 1, PLANK.board0 - 0.02, H.y1 + 0.12, -0.06, -0.036);
      trim(-0.01, 1.01, H.y1, H.y1 + 0.14, -0.06, -0.036, 'x');
      trim(-0.02, 1.02, H.y1 + 0.14, H.y1 + 0.165, -0.085, -0.036, 'x', 0.85);
    } else {
      trim(H.a0 - 0.08, H.a0, H.y0 - 0.05, H.y1 + 0.08, -0.06, -0.036);
      trim(H.a1, H.a1 + 0.08, H.y0 - 0.05, H.y1 + 0.08, -0.06, -0.036);
      trim(H.a0 - 0.1, H.a1 + 0.1, H.y1, H.y1 + 0.1, -0.06, -0.036, 'x');
      trim(H.a0 - 0.12, H.a1 + 0.12, H.y1 + 0.1, H.y1 + 0.125, -0.085, -0.036, 'x', 0.85);
      if (op === 'window') trim(H.a0 - 0.06, H.a1 + 0.06, H.y0 - 0.16, H.y0 - 0.05, -0.06, -0.036, 'x');
    }
  }
}
void THREE;
