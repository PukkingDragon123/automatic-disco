// Stand-in kits for the other shell materials (art-structures' Blender wall kits replace them in R3):
//   brick       a concrete strip footing, brick piers and courses with concrete lintels, a slate roof on rafters
//   sheet iron  pad footings, steel posts and girts, corrugated sheets bolted to the girts, a corrugated roof
//   concrete    a strip footing, the rebar cage (frame), cast lifts with form-tie holes, a flat slab with a parapet
//   steel       pad footings with base plates, I-beam columns and girts, riveted plate panels, a corrugated roof
import * as THREE from 'three';
import { segMatrix, sbox, at, HOLES, R, type ShellKit, type Build, type KitCtx } from './kit';
import { KIT_MATS, site, roofStrip, floorStrip, opening, WALL_H } from './common';
import type { Piece } from '../shell';
import type { Seg } from '../grid';

/** where a thick wall's body starts and ends along its metre: corners interlock without overlapping */
function wallEnds(s: Seg, outer: number, inner: number): [number, number] {
  const a0 = s.corner0 === 'convex' ? -outer : s.corner0 === 'concave' ? outer : 0;
  const a1 = s.corner1 === 'convex' ? 1 - inner : s.corner1 === 'concave' ? 1 + inner : 1;
  return [a0, a1];
}
/** the parts of a wall band [y0, y1] left by an opening's hole (a ranges) */
function around(H: { a0: number; a1: number; y0: number; y1: number } | null, a0: number, a1: number, y0: number, y1: number): [number, number, number, number][] {
  if (!H || y1 <= H.y0 || y0 >= H.y1) return [[a0, a1, y0, y1]];
  const out: [number, number, number, number][] = [];
  if (y0 < H.y0) out.push([a0, a1, y0, H.y0]);
  out.push([a0, H.a0, Math.max(y0, H.y0), Math.min(y1, H.y1)], [H.a1, a1, Math.max(y0, H.y0), Math.min(y1, H.y1)]);
  if (y1 > H.y1) out.push([a0, a1, H.y1, y1]);
  return out.filter(([x0, x1, ya, yb]) => x1 - x0 > 0.005 && yb - ya > 0.005);
}
const box = (b: Build, key: string, F: THREE.Matrix4, a0: number, a1: number, y0: number, y1: number, z0: number, z1: number, grain: 'x' | 'y' | 'z' = 'x', tint = 1, abs = false, faces?: string, off: [number, number] = [0, 0]) =>
  sbox(b.g(key), F, a0, a1, y0, y1, z0, z1, b.o(key, grain, tint, off, faces), abs);
/** a pad footing under a post */
function pad(b: Build, F: THREE.Matrix4, ac: number, r: R, top = 0.1) {
  b.g('pad').prism([[ac - 0.16, -0.45], [ac + 0.16, -0.45], [ac + 0.13, top], [ac - 0.13, top]], 0.28, at(F, 0, 0, 0.02), b.o('pad', 'x', r.range(0.85, 1.02), [r.range(0, 2), 0]));
}
/** bolt heads in a row */
function bolts(b: Build, F: THREE.Matrix4, a0: number, a1: number, y: number, z: number, step: number, sz = 0.014) {
  for (let a = a0; a <= a1 + 1e-6; a += step) box(b, 'nail', F, a - sz / 2, a + sz / 2, y - sz / 2, y + sz / 2, z - 0.006, z, 'x', 1, false, 'z');
}
/** a corrugated sheet in a wall frame: ribs run up the wall; the profile sits outside z = zIn */
function corrWall(b: Build, F: THREE.Matrix4, a0: number, a1: number, y0: number, y1: number, zIn: number, tint: number) {
  const pitch = 0.125, amp = 0.018, th = 0.004, n = Math.max(2, Math.round(((a1 - a0) / pitch) * 4));
  const outer: [number, number][] = [], inner: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, h = amp * 0.5 * (1 - Math.cos(((a - a0) / pitch) * Math.PI * 2));
    inner.push([a, h]); outer.push([a, h + th]);
  }
  // prism local x = along, local y = outward (frame -z), extruded along frame y
  const M = new THREE.Matrix4().multiplyMatrices(F, new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)).setPosition(0, (y0 + y1) / 2, zIn));
  b.g('corr').prism([...inner, ...outer.reverse()], y1 - y0, M, { rep: b.rep('corr'), grain: 'z', tint, off: [0, 0] }, false);
}

// ------------------------------------------------------------------ brick
const BR = { out: 0.12, inn: 0.1 };
export const brickKit: ShellKit = {
  mats: KIT_MATS, site,
  footing(b, c, p, s) {
    const F = segMatrix(s, c.y), [a0, a1] = wallEnds(s, BR.out + 0.06, BR.inn + 0.06), r = new R(p.i, 3);
    b.begin(p.i, 0.25);
    box(b, 'pad', F, a0, a1, -0.45, 0.06, -BR.out - 0.06, BR.inn + 0.06, 'x', r.range(0.88, 1.02), true);
  },
  frame(b, c, p, s) {
    // a pier at the start and the first lift of courses (with the damp course on top of the footing)
    const F = segMatrix(s, c.y), [a0, a1] = wallEnds(s, BR.out, BR.inn), r = new R(p.i, 4), op = c.openingOn(s.i), H = op ? HOLES[op] : null;
    b.begin(p.i, 0.45);
    box(b, 'brick', F, a0, Math.max(a0 + 0.24, 0.24), 0.06, WALL_H - 0.1, -BR.out, BR.inn, 'x', r.range(0.88, 1), true);
    b.begin(p.i, 0.4);
    box(b, 'lintel', F, a0, a1, 0.06, 0.08, -BR.out - 0.005, BR.inn + 0.005, 'x', 0.55, true);
    for (const [x0, x1, y0, y1] of around(H, Math.max(a0 + 0.24, 0.24), a1, 0.08, 0.68)) box(b, 'brick', F, x0, x1, y0, y1, -BR.out, BR.inn, 'x', r.range(0.9, 1.02), true);
  },
  clad(b, c, p, s) {
    const F = segMatrix(s, c.y), [a0, a1] = wallEnds(s, BR.out, BR.inn), r = new R(p.i, 5), op = c.openingOn(s.i), H = op ? HOLES[op] : null;
    const s0 = Math.max(a0 + 0.24, 0.24);
    for (const [y0, y1] of [[0.68, 1.28], [1.28, 1.88], [1.88, 2.48], [2.48, WALL_H - 0.1]]) {
      b.begin(p.i, 0.4);
      for (const [x0, x1, ya, yb] of around(H, s0, a1, y0, y1)) box(b, 'brick', F, x0, x1, ya, yb, -BR.out, BR.inn, 'x', r.range(0.9, 1.02), true);
    }
    // the concrete ring beam on top, lintels over openings, a brick-on-edge sill under a window
    b.begin(p.i, 0.35);
    box(b, 'lintel', F, a0, a1, WALL_H - 0.1, WALL_H, -BR.out - 0.01, BR.inn, 'x', r.range(0.85, 0.95), true);
    if (H) {
      box(b, 'lintel', F, H.a0 - 0.12, H.a1 + 0.12, H.y1, H.y1 + 0.16, -BR.out - 0.012, BR.inn, 'x', 0.9, true);
      if (op === 'window') box(b, 'brick', F, H.a0 - 0.05, H.a1 + 0.05, H.y0 - 0.08, H.y0, -BR.out - 0.05, BR.inn, 'y', 0.8, true);
    }
  },
  roof(b, c, p, g) { roofStrip(b, c, p, g, 'slate', { rafter: 'stud', deck: 'slate', trim: 'trim', gable: 'brick', gableStyle: 'courses', gableDepth: [-BR.out, BR.inn] }); },
  floor(b, c, p, r) { floorStrip(b, c, p, r); },
  opening(b, c, p, s, kind) { opening(b, c, p, s, kind, segMatrix(s, c.y), { wood: true, frameKey: 'trim', zOut: -0.02 }); },
};

// ------------------------------------------------------------------ sheet iron
export const sheetKit: ShellKit = {
  mats: KIT_MATS, site,
  footing(b, c, p, s) {
    const F = segMatrix(s, c.y), r = new R(p.i, 3), [a0, a1] = wallEnds(s, 0.08, 0.1);
    b.begin(p.i, 0.25);
    if (s.corner0 || s.along % 2 === 0) pad(b, F, s.corner0 ? 0.04 : 0.04, r, 0.1);
    // a low concrete kerb the sheets stand on
    box(b, 'pad', F, a0, a1, -0.1, 0.14, -0.08, 0.08, 'x', r.range(0.9, 1.02), true);
  },
  frame(b, c, p, s) {
    const F = segMatrix(s, c.y), r = new R(p.i, 4), op = c.openingOn(s.i), H = op ? HOLES[op] : null, [a0, a1] = wallEnds(s, 0, 0.1);
    b.begin(p.i, 0.5);
    // a square hollow post with a base plate and bolts
    box(b, 'beam', F, 0, 0.08, 0.14, WALL_H, 0, 0.08, 'y', r.range(0.9, 1));
    box(b, 'iron', F, -0.03, 0.11, 0.14, 0.155, -0.03, 0.11, 'x', 0.9);
    for (const [x, z] of [[-0.015, -0.015], [0.095, -0.015], [-0.015, 0.095], [0.095, 0.095]]) box(b, 'nail', F, x - 0.01, x + 0.01, 0.155, 0.17, z - 0.01, z + 0.01, 'x', 1, false, 'Y');
    if (H) { box(b, 'beam', F, H.a0 - 0.06, H.a0, 0.14, WALL_H, 0.01, 0.07, 'y'); box(b, 'beam', F, H.a1, H.a1 + 0.06, 0.14, WALL_H, 0.01, 0.07, 'y'); box(b, 'beam', F, H.a0 - 0.06, H.a1 + 0.06, H.y1, H.y1 + 0.08, 0.01, 0.07, 'x'); }
    // girts (C channels) across the outside of the posts, and the eave beam
    b.begin(p.i, 0.45);
    for (const gy of [0.45, 1.55, 2.6]) {
      if (H && gy > H.y0 - 0.05 && gy < H.y1 + 0.1) { if (H.a0 - 0.06 > a0 + 0.08) box(b, 'purlin', F, 0.08, H.a0 - 0.06, gy - 0.05, gy + 0.05, -0.04, 0, 'x', 0.9); if (a1 > H.a1 + 0.06) box(b, 'purlin', F, H.a1 + 0.06, a1, gy - 0.05, gy + 0.05, -0.04, 0, 'x', 0.9); }
      else box(b, 'purlin', F, s.corner0 ? -0.04 : 0, a1, gy - 0.05, gy + 0.05, -0.04, 0, 'x', 0.9);
    }
    box(b, 'beam', F, a0, a1, WALL_H - 0.12, WALL_H, 0, 0.08, 'x', 0.85);
  },
  clad(b, c, p, s) {
    const F = segMatrix(s, c.y), r = new R(p.i, 5), op = c.openingOn(s.i), H = op ? HOLES[op] : null;
    const a0 = s.corner0 === 'convex' ? -0.04 : s.corner0 === 'concave' ? 0.064 : 0, a1 = 1;
    for (const [y0, y1] of [[0.12, 1.62], [1.52, WALL_H + 0.02]]) {
      b.begin(p.i, 0.45);
      const t = r.range(0.85, 1.05);
      for (const [x0, x1, ya, yb] of around(H, a0, a1, y0, y1)) corrWall(b, F, x0, x1, ya, yb, -0.04, t);
      for (const gy of [0.45, 1.55, 2.6]) if (gy > y0 && gy < y1 && !(H && gy > H.y0 - 0.05 && gy < H.y1 + 0.1)) bolts(b, F, a0 + 0.0625, a1 - 0.03, gy, -0.064, 0.25);
    }
    b.begin(p.i, 0.35);
    // corner flashing (an angle over the sheet ends) and flashings round an opening
    if (s.corner0 === 'convex') { box(b, 'purlin', F, -0.07, 0.08, 0.12, WALL_H, -0.075, -0.065, 'y'); box(b, 'purlin', F, -0.075, -0.065, 0.12, WALL_H, -0.07, 0.08, 'y'); }
    if (H) {
      box(b, 'purlin', F, H.a0 - 0.05, H.a0, H.y0 - (op === 'window' ? 0.05 : 0), H.y1 + 0.05, -0.08, -0.04, 'y');
      box(b, 'purlin', F, H.a1, H.a1 + 0.05, H.y0 - (op === 'window' ? 0.05 : 0), H.y1 + 0.05, -0.08, -0.04, 'y');
      box(b, 'purlin', F, H.a0 - 0.08, H.a1 + 0.08, H.y1, H.y1 + 0.05, -0.09, -0.04, 'x');
    }
  },
  roof(b, c, p, g) { roofStrip(b, c, p, g, 'corrugated', { rafter: 'beam', deck: 'corr', trim: 'purlin', gable: 'corr', gableStyle: 'sheet', gableDepth: [-0.065, -0.04] }); },
  floor(b, c, p, r) { floorStrip(b, c, p, r); },
  opening(b, c, p, s, kind) { opening(b, c, p, s, kind, segMatrix(s, c.y), { wood: false, frameKey: 'beam', zOut: -0.06 }); },
};

// ------------------------------------------------------------------ concrete
const CO = { out: 0.1, inn: 0.12 };
export const concreteKit: ShellKit = {
  mats: KIT_MATS, site,
  footing(b, c, p, s) {
    const F = segMatrix(s, c.y), [a0, a1] = wallEnds(s, CO.out + 0.08, CO.inn + 0.08), r = new R(p.i, 3);
    b.begin(p.i, 0.25);
    box(b, 'pad', F, a0, a1, -0.45, 0.05, -CO.out - 0.08, CO.inn + 0.08, 'x', r.range(0.85, 1), true);
  },
  frame(b, c, p, s) {
    // the rebar cage: verticals every 0.2 m, horizontals every 0.3 m, wired where they cross
    const F = segMatrix(s, c.y), op = c.openingOn(s.i), H = op ? HOLES[op] : null, [a0, a1] = wallEnds(s, 0, 0.06);
    const inHole = (a: number, y: number) => !!H && a > H.a0 - 0.02 && a < H.a1 + 0.02 && y > H.y0 - 0.02 && y < H.y1 + 0.02;
    b.begin(p.i, 0.5);
    for (let a = 0.1; a < 1; a += 0.2) {
      const segsY = H && a > H.a0 - 0.02 && a < H.a1 + 0.02 ? [[0.05, H.y0 - 0.03], [H.y1 + 0.03, WALL_H - 0.05]] : [[0.05, WALL_H - 0.05]];
      for (const [y0, y1] of segsY) if (y1 - y0 > 0.05) box(b, 'rebar', F, a - 0.007, a + 0.007, y0, y1, -0.007, 0.007, 'y');
    }
    b.begin(p.i, 0.4);
    for (let y = 0.2; y < WALL_H - 0.05; y += 0.3) {
      const runs = H && y > H.y0 - 0.02 && y < H.y1 + 0.02 ? [[a0, H.a0 - 0.03], [H.a1 + 0.03, a1]] : [[a0, a1]];
      for (const [x0, x1] of runs) if (x1 - x0 > 0.05) box(b, 'rebar', F, x0, x1, y - 0.007, y + 0.007, 0.007, 0.021, 'x');
      for (let a = 0.1; a < 1; a += 0.2) if (!inHole(a, y)) box(b, 'iron', F, a - 0.012, a + 0.012, y - 0.012, y + 0.012, -0.002, 0.026, 'x', 0.7);
    }
  },
  clad(b, c, p, s) {
    const F = segMatrix(s, c.y), [a0, a1] = wallEnds(s, CO.out, CO.inn), r = new R(p.i, 5), op = c.openingOn(s.i), H = op ? HOLES[op] : null;
    const lifts = [[0.05, 1.0], [1.0, 2.0], [2.0, WALL_H]];
    for (const [y0, y1] of lifts) {
      b.begin(p.i, 0.4);
      for (const [x0, x1, ya, yb] of around(H, a0, a1, y0, y1)) box(b, 'conc', F, x0, x1, ya, yb, -CO.out, CO.inn, 'x', r.range(0.9, 1.03), true);
      // form-tie holes on the face, a lift line where the next pour starts
      for (const ty of [y0 + 0.25, y0 + 0.72]) for (const ta of [0.25, 0.75]) if (!(H && ta > H.a0 - 0.05 && ta < H.a1 + 0.05 && ty > H.y0 - 0.05 && ty < H.y1 + 0.05) && ty < WALL_H - 0.05) box(b, 'iron', F, ta - 0.014, ta + 0.014, ty - 0.014, ty + 0.014, -CO.out - 0.002, -CO.out + 0.004, 'x', 0.45, false, 'z');
      if (y0 > 0.1) for (const [x0, x1] of (H && y0 > H.y0 && y0 < H.y1 ? [[a0, H.a0], [H.a1, a1]] : [[a0, a1]])) box(b, 'pad', F, x0, x1, y0 - 0.006, y0 + 0.006, -CO.out - 0.003, -CO.out + 0.002, 'x', 0.6, false, 'z');
    }
    if (H) { b.begin(p.i, 0.3); box(b, 'lintel', F, H.a0 - 0.1, H.a1 + 0.1, H.y1, H.y1 + 0.2, -CO.out - 0.015, CO.inn, 'x', 0.85, true); }
  },
  roof(b, c, p, g) { roofStrip(b, c, p, g, 'slab', { rafter: 'beam', deck: 'conc', trim: 'lintel', gable: 'conc', gableStyle: 'sheet', gableDepth: [-CO.out, CO.inn] }); },
  floor(b, c, p, r) { floorStrip(b, c, p, r); },
  opening(b, c, p, s, kind) { opening(b, c, p, s, kind, segMatrix(s, c.y), { wood: false, frameKey: 'beam', zOut: -0.04 }); },
};

// ------------------------------------------------------------------ steel
export const steelKit: ShellKit = {
  mats: KIT_MATS, site,
  footing(b, c, p, s) {
    const F = segMatrix(s, c.y), r = new R(p.i, 3), [a0, a1] = wallEnds(s, 0.1, 0.12);
    b.begin(p.i, 0.25);
    pad(b, F, 0.06, r, 0.12);
    box(b, 'pad', F, a0, a1, -0.12, 0.12, -0.1, 0.12, 'x', r.range(0.9, 1.02), true);
  },
  frame(b, c, p, s) {
    const F = segMatrix(s, c.y), r = new R(p.i, 4), op = c.openingOn(s.i), H = op ? HOLES[op] : null, [a0, a1] = wallEnds(s, 0, 0.12);
    // an I-beam column: two flanges and the web, on a bolted base plate
    b.begin(p.i, 0.5);
    const t = r.range(0.9, 1);
    box(b, 'beam', F, 0, 0.12, 0.14, WALL_H, 0, 0.014, 'y', t);
    box(b, 'beam', F, 0, 0.12, 0.14, WALL_H, 0.106, 0.12, 'y', t);
    box(b, 'beam', F, 0.054, 0.066, 0.14, WALL_H, 0.014, 0.106, 'y', t * 0.9);
    box(b, 'iron', F, -0.03, 0.15, 0.12, 0.14, -0.03, 0.15, 'x', 0.85);
    for (const [x, z] of [[-0.01, -0.01], [0.13, -0.01], [-0.01, 0.13], [0.13, 0.13]]) box(b, 'nail', F, x - 0.012, x + 0.012, 0.14, 0.158, z - 0.012, z + 0.012, 'x', 1, false, 'Y');
    if (H) { box(b, 'beam', F, H.a0 - 0.08, H.a0, 0.14, WALL_H, 0.02, 0.1, 'y'); box(b, 'beam', F, H.a1, H.a1 + 0.08, 0.14, WALL_H, 0.02, 0.1, 'y'); box(b, 'beam', F, H.a0 - 0.08, H.a1 + 0.08, H.y1, H.y1 + 0.1, 0.02, 0.1, 'x'); }
    b.begin(p.i, 0.45);
    for (const gy of [0.6, 1.56, 2.5]) {
      if (H && gy > H.y0 - 0.05 && gy < H.y1 + 0.12) continue;
      box(b, 'purlin', F, s.corner0 ? -0.04 : 0, a1, gy - 0.06, gy + 0.06, -0.04, 0, 'x', 0.9);
    }
    box(b, 'beam', F, a0, a1, WALL_H - 0.14, WALL_H, 0, 0.12, 'x', 0.85);
  },
  clad(b, c, p, s) {
    const F = segMatrix(s, c.y), r = new R(p.i, 5), op = c.openingOn(s.i), H = op ? HOLES[op] : null;
    const a0 = s.corner0 === 'convex' ? -0.06 : s.corner0 === 'concave' ? 0.06 : 0, a1 = 1;
    for (const [y0, y1] of [[0.12, 1.56], [1.56, WALL_H]]) {
      b.begin(p.i, 0.45);
      for (const [x0, x1, ya, yb] of around(H, a0, a1, y0, y1)) {
        box(b, 'plate', F, x0 + 0.002, x1 - 0.002, ya + 0.002, yb - 0.002, -0.06, -0.04, 'x', r.range(0.88, 1.02), true);
        // bolts round the panel edge
        if (x1 - x0 > 0.2) { bolts(b, F, x0 + 0.05, x1 - 0.04, ya + 0.04, -0.06, 0.15, 0.016); bolts(b, F, x0 + 0.05, x1 - 0.04, yb - 0.04, -0.06, 0.15, 0.016); }
      }
    }
    if (s.corner0 === 'convex') { b.begin(p.i, 0.3); box(b, 'beam', F, -0.08, 0.06, 0.12, WALL_H, -0.08, -0.06, 'y'); box(b, 'beam', F, -0.08, -0.06, 0.12, WALL_H, -0.08, 0.06, 'y'); }
  },
  roof(b, c, p, g) { roofStrip(b, c, p, g, 'corrugated', { rafter: 'beam', deck: 'corr', trim: 'beam', gable: 'plate', gableStyle: 'sheet', gableDepth: [-0.06, -0.04] }); },
  floor(b, c, p, r) { floorStrip(b, c, p, r); },
  opening(b, c, p, s, kind) { opening(b, c, p, s, kind, segMatrix(s, c.y), { wood: false, frameKey: 'beam', zOut: -0.07 }); },
};
export type { Piece, KitCtx };
