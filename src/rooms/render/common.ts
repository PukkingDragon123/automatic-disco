// What every shell kit shares: the material slots (library pixel textures), the staked-out site, the roof (rafters,
// decking or sheets, fascia, barge boards, gable infill), the floor strips and the openings (door, window, wall port).
import * as THREE from 'three';
import { at, sbox, gableMatrix, slopeMatrix, HOLES, R, type Build, type KitCtx, type KitMat, type RoofGeo } from './kit';
import type { Piece, OpeningKind } from '../shell';
import type { Seg, Rect } from '../grid';
import type { FloorId } from '../materials';

/** every material slot the stand-in kits use (one THREE material each, shared by all rooms) */
export const KIT_MATS: Record<string, KitMat> = {
  stud: { tex: 'wood_light', hd: 2 }, sill: { tex: 'wood_dark', hd: 2 }, board: { tex: 'plank', hd: 2, vOff: 0.125 }, trim: { tex: 'plank', hd: 2, color: 0xe2cfae, vOff: 0.125 },
  nail: { tex: 'metal_dark', hd: 1, shadow: false }, iron: { tex: 'metal_dark', hd: 2 }, pad: { tex: 'concrete_b', hd: 2 }, stone: { tex: 'stone_rough', hd: 2 },
  roofboard: { tex: 'plank', hd: 2, color: 0xb8aa98, vOff: 0.125 }, batten: { tex: 'wood_dark', hd: 2 }, slate: { tex: 'p_shingles', hd: 2, color: 0x9aa0a6 },
  corr: { tex: 'metal_sheet', hd: 2 }, purlin: { tex: 'q_steel_dark', hd: 2 }, brick: { tex: 'wall_brick', hd: 2 }, lintel: { tex: 'concrete_b', hd: 2 },
  conc: { tex: 'wall_concrete', hd: 2 }, rebar: { tex: 'metal_rusty', hd: 1 }, plate: { tex: 'q_steel_grey', hd: 2 }, beam: { tex: 'q_steel_dark', hd: 2 },
  glass: { tex: 'glass_dark', hd: 2, transparent: true, opacity: 0.72, flag: 0, shadow: false }, rubber: { tex: 'metal_dark', hd: 1, color: 0x45403c },
  f_plank: { tex: 'wood_floor', hd: 2 }, f_brick: { tex: 'zp_bricks', hd: 2, color: 0x948470 }, f_sheet: { tex: 'deck_plate', hd: 2 }, f_conc: { tex: 'concrete', hd: 2 }, f_steel: { tex: 'ix_tread', hd: 2 },
  stake: { tex: 'wood_light', hd: 2, color: 0xe8d8b8 }, rope: { tex: 'zw_rope', hd: 1, shadow: false }, chalk: { tex: 'wood_trim', hd: 1, color: 0xf4f1e8, shadow: false }, tape: { tex: 'zw_hazard_tape', hd: 1, shadow: false },
  paint: { tex: 'metal_painted_green', hd: 2 },
};
export function registerKitMat(key: string, m: KitMat) { KIT_MATS[key] = m; }

export const WALL_H = 3;

// ------------------------------------------------------------------ the site (stakes, string lines, chalk)
export function site(b: Build, c: KitCtx) {
  const segs = c.plan.segs, y = c.y;
  b.begin(-1, 0);
  // the chalked outline on the ground
  for (const s of segs) {
    const F = new THREE.Matrix4().makeBasis(new THREE.Vector3(s.dx, 0, s.dz), new THREE.Vector3(0, 1, 0), new THREE.Vector3().crossVectors(new THREE.Vector3(s.dx, 0, s.dz), new THREE.Vector3(0, 1, 0))).setPosition(s.x0, y, s.z0);
    sbox(b.g('chalk'), F, s.corner0 === 'convex' ? -0.03 : 0, s.corner1 === 'convex' ? 1.03 : 1, 0.004, 0.012, -0.03, 0.03, b.o('chalk', 'x', 1, [0, 0], 'Y'));
  }
  const stake = (x: number, z: number, h: number, k: number) => {
    const r = new R(Math.round(x * 100), Math.round(z * 100), k);
    const M = at(new THREE.Matrix4(), x, y, z, r.range(-0.04, 0.04), r.range(0, 3), r.range(-0.04, 0.04));
    sbox(b.g('stake'), M, -0.022, 0.022, -0.12, h, -0.022, 0.022, b.o('stake', 'y', r.range(0.85, 1.05)));
    b.g('stake').prism([[0.022, 0], [-0.022, 0], [0, -0.1]], 0.044, at(M, 0, -0.12, 0), b.o('stake', 'y'), true);
    return M;
  };
  const board = (x0: number, z0: number, x1: number, z1: number, yb: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), M = at(new THREE.Matrix4(), (x0 + x1) / 2, y + yb, (z0 + z1) / 2, 0, Math.atan2(-(z1 - z0), x1 - x0), 0);
    sbox(b.g('stake'), M, -L / 2, L / 2, -0.05, 0.05, -0.011, 0.011, b.o('stake', 'x', 0.9));
    for (const t of [-L / 2 + 0.03, L / 2 - 0.03]) sbox(b.g('nail'), M, t - 0.006, t + 0.006, -0.006, 0.006, -0.014, -0.011, b.o('nail', 'x', 1, [0, 0], 'z'));
  };
  // batter boards: an L of two boards on three stakes outside each convex corner, the strings over them
  const BY = 0.38, OUT = 0.6, LEN = 1.0;
  for (const s of segs) {
    const prev = segs[(s.i - 1 + segs.length) % segs.length];
    if (s.corner0 === 'convex') {
      const cx = s.x0 + (prev.nx + s.nx) * OUT, cz = s.z0 + (prev.nz + s.nz) * OUT;
      const ax = cx - prev.dx * LEN, az = cz - prev.dz * LEN, bx = cx + s.dx * LEN, bz = cz + s.dz * LEN;
      stake(cx, cz, BY + 0.06, 1); stake(ax, az, BY + 0.06, 2); stake(bx, bz, BY + 0.06, 3);
      board(ax, az, cx, cz, BY); board(cx, cz, bx, bz, BY);
      // a twist of marking tape on the corner stake
      sbox(b.g('tape'), at(new THREE.Matrix4(), cx, y, cz), -0.03, 0.03, BY + 0.06, BY + 0.11, -0.03, 0.03, b.o('tape', 'x'));
    } else if (s.corner0 === 'concave') stake(s.x0, s.z0, 0.3, 4);
  }
  // one string per straight run, past its convex ends to the batter boards
  for (const s of segs) {
    if (!s.corner0) continue;
    const run = segs.filter((q) => q.side === s.side), e = run[run.length - 1];
    const x0 = s.x0 - (s.corner0 === 'convex' ? s.dx * OUT : 0), z0 = s.z0 - (s.corner0 === 'convex' ? s.dz * OUT : 0);
    const x1 = e.x1 + (e.corner1 === 'convex' ? s.dx * OUT : 0), z1 = e.z1 + (e.corner1 === 'convex' ? s.dz * OUT : 0);
    const L = Math.hypot(x1 - x0, z1 - z0), M = at(new THREE.Matrix4(), (x0 + x1) / 2, y + BY + 0.058, (z0 + z1) / 2, 0, Math.atan2(-(z1 - z0), x1 - x0), 0);
    b.g('rope').box(L, 0.008, 0.008, M, b.o('rope', 'x'));
  }
}

// ------------------------------------------------------------------ roofs
export type RoofStyle = 'boards' | 'slate' | 'corrugated' | 'slab';
export interface RoofKeys { rafter: string; deck: string; trim: string; gable: string; gableStyle: 'boards' | 'courses' | 'sheet'; gableDepth: [number, number] }

/** one strip of a gable roof (or of a flat slab) */
export function roofStrip(b: Build, c: KitCtx, p: Piece, g: RoofGeo, style: RoofStyle, K: RoofKeys) {
  if (style === 'slab') return slabStrip(b, c, p, g, K);
  const k = p.strip!, last = k === g.rf.len - 1, y = c.y;
  const L = (g.rf.span / 2 + g.eave) / g.cos;
  const gab = p.gable ?? [];
  // the along-ridge range of this strip (u: metres from the strip's centre toward the far end)
  // a wing's open end runs on into the main roof until its ridge dives under the main slope (the valley)
  const into = wingInto(c, g);
  const u0 = -0.5 - (gab.includes(0) ? g.gableOh : 0) - (k === 0 && g.rf.open[0] ? into : 0);
  const u1 = 0.5 + (gab.includes(1) ? g.gableOh : 0) + (last && g.rf.open[1] ? into : 0);
  const R0 = new R(p.i, 31);
  const sides: (0 | 1)[] = [0, 1];
  const frames = sides.map((sd) => slopeMatrix(g, sd, k, y));
  // a layer `h` above the rafters' underside meets its mirror over the ridge this far up the slope
  const zr = (h: number) => -h * g.tan - 0.002;
  const ub = (F: { M: THREE.Matrix4; xs: number }, key: string, ua: number, ubb: number, y0: number, y1: number, z0: number, z1: number, grain: 'x' | 'y' | 'z', tint = 1, faces?: string) => {
    const xa = F.xs * ua, xb = F.xs * ubb;
    sbox(b.g(key), F.M, Math.min(xa, xb), Math.max(xa, xb), y0, y1, z0, z1, b.o(key, grain, tint, [R0.range(0, 3), R0.range(0, 3)], faces));
  };
  // rafters (and the barge rafters out on the gable overhangs): a pair per position
  b.begin(p.i, 0.3);
  const rafterAt = [-0.475, 0.025, ...(last ? [0.475] : [])];
  if (gab.includes(0)) rafterAt.push(u0 + 0.025);
  if (gab.includes(1)) rafterAt.push(u1 - 0.025);
  const rd = style === 'corrugated' ? 0.12 : 0.14;
  for (const F of frames) for (const u of rafterAt) ub(F, K.rafter, u - 0.025, u + 0.025, 0, rd, zr(rd), L, 'z', R0.range(0.85, 1.05));
  if (style === 'corrugated') {
    // purlins across the rafters, then the sheets down the slope
    b.begin(p.i, 0.25);
    for (const F of frames) for (const z of [0.25, L * 0.5, L - 0.18]) ub(F, K.rafter, u0, u1, rd, rd + 0.06, z - 0.035, z + 0.035, 'x', 0.9);
    for (const F of frames) {
      b.begin(p.i, 0.25);
      corrugated(b, K.deck, F, u0, u1, rd + 0.06, zr(rd + 0.08), L + 0.04, R0.range(0.9, 1.05));
      // bolt heads along the purlins
      for (const z of [0.25, L * 0.5, L - 0.18]) for (let u = u0 + 0.12; u < u1 - 0.05; u += 0.25) ub(F, 'nail', u - 0.012, u + 0.012, rd + 0.085, rd + 0.095, z - 0.012, z + 0.012, 'x', 1, 'Y');
    }
  } else if (style === 'slate') {
    // sheathing, then slate courses lapped up the slope (from the eave), each course a little proud of the last
    for (const F of frames) {
      b.begin(p.i, 0.25);
      ub(F, 'roofboard', u0, u1, rd, rd + 0.02, zr(rd + 0.02), L, 'z', 0.8);
      const n = Math.ceil(L / 0.2);
      for (let j = 0; j < n; j++) {
        if (j % 4 === 0) b.begin(p.i, 0.2);
        const z1 = L + 0.02 - j * 0.2, z0 = Math.max(zr(rd + 0.05), z1 - 0.3);
        const tilt = 0.035;
        const off = (j % 2) * 0.125;
        const M = at(F.M, 0, rd + 0.02 + tilt / 2 + 0.004, (z0 + z1) / 2, -Math.atan2(tilt, z1 - z0));
        const xa = F.xs * u0, xb = F.xs * u1;
        sbox(b.g(K.deck), M, Math.min(xa, xb), Math.max(xa, xb), -0.008, 0.008, -(z1 - z0) / 2, (z1 - z0) / 2, b.o(K.deck, 'x', R0.range(0.88, 1.06), [off, j * 0.37]));
      }
    }
  } else {
    // boards: board-and-batten down each slope, four boards to the metre, battens over the joints
    for (const F of frames) {
      const nb = Math.max(1, Math.round((u1 - u0) / 0.25)), w = (u1 - u0) / nb;
      for (let j = 0; j < nb; j++) {
        b.begin(p.i, 0.25);
        const ua = u0 + j * w + 0.003, ubb = u0 + (j + 1) * w - 0.003;
        ub(F, K.deck, ua, ubb, rd, rd + 0.022, zr(rd + 0.022), L, 'z', R0.range(0.78, 1.02));
        // nails into each rafter it crosses (a pair at the eave, the middle and the ridge)
        for (const z of [0.12, L * 0.5, L - 0.08]) ub(F, 'nail', (ua + ubb) / 2 - 0.035, (ua + ubb) / 2 - 0.023, rd + 0.022, rd + 0.026, z - 0.006, z + 0.006, 'x', 1, 'Y');
      }
      b.begin(p.i, 0.2);
      for (let j = 0; j <= nb; j++) {
        const u = u0 + j * w;
        if (j === 0 || j === nb) continue;
        ub(F, K.trim, u - 0.025, u + 0.025, rd + 0.022, rd + 0.04, zr(rd + 0.04), L, 'z', R0.range(0.85, 1));
      }
    }
  }
  // fascia along the eaves, the ridge cap, barge boards on the gable ends
  b.begin(p.i, 0.2);
  const top = style === 'corrugated' ? rd + 0.1 : style === 'slate' ? rd + 0.06 : rd + 0.04;
  for (const F of frames) {
    ub(F, K.trim, u0, u1, -0.06, top, L, L + 0.025, 'x', 0.95);
    ub(F, style === 'corrugated' ? 'purlin' : K.trim, u0, u1, top, top + 0.018, zr(top + 0.018), 0.16, 'x', 0.9);
    for (const e of gab) { const u = e === 0 ? u0 : u1, d = e === 0 ? 1 : -1; ub(F, K.trim, Math.min(u, u + d * 0.025), Math.max(u, u + d * 0.025), -0.08, top + 0.02, zr(top + 0.02), L + 0.025, 'z', 0.95); }
  }
  // gable infill on the closed ends
  for (const e of gab) gableInfill(b, c, p, g, e as 0 | 1, K);
}

function corrugated(b: Build, key: string, F: { M: THREE.Matrix4; xs: number }, u0: number, u1: number, y: number, z0: number, L: number, tint: number) {
  // a sine-ish rib profile across the strip, extruded down the slope; 0.0125 m rib height, 0.125 m pitch
  const pitch = 0.125, amp = 0.0125, th = 0.004;
  const n = Math.max(2, Math.round((u1 - u0) / pitch) * 4);
  const top: [number, number][] = [], bot: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((u1 - u0) * i) / n, h = amp * 0.5 * (1 - Math.cos(((u - u0) / pitch) * Math.PI * 2));
    const x = F.xs * u;
    top.push([x, y + h + th]); bot.push([x, y + h]);
  }
  // as a closed loop: along the top, back along the bottom (the side walls of the "prism" are the sheet's faces)
  const loop = F.xs > 0 ? [...bot, ...top.reverse()] : [...top, ...bot.reverse()];
  b.g(key).prism(loop, L - z0, at(F.M, 0, 0, (L + z0) / 2, 0, 0, 0), { rep: b.rep(key), grain: 'z', tint, off: [0, 0] }, false);
}

/** a flat concrete slab roof (one strip), with a parapet coping round the edge */
/** how far a wing's roof runs on into the main rect: half its span (where its ridge meets the main slope), inside the main */
function wingInto(c: KitCtx, g: RoofGeo) {
  if (!g.rf.open[0] && !g.rf.open[1]) return 0;
  const m = c.plan.outline.rects[0];
  return Math.max(0, Math.min(g.rf.span / 2 + 0.1, (g.rf.axis === 'x' ? m.w : m.d) - 0.1));
}
/** does a wing join the main rect along this side of strip [s0, s1] (side 0: the low-coordinate long edge)? */
function wingOnSide(c: KitCtx, g: RoofGeo, side: 0 | 1, s0: number, s1: number) {
  if (g.rf.rect !== 0) return false;
  const r = g.r, ax = g.rf.axis;
  return c.plan.outline.rects.slice(1).some((w) => ax === 'x'
    ? (side === 0 ? w.z + w.d === r.z : w.z === r.z + r.d) && w.x < s1 && w.x + w.w > s0
    : (side === 0 ? w.x + w.w === r.x : w.x === r.x + r.w) && w.z < s1 && w.z + w.d > s0);
}
function slabStrip(b: Build, c: KitCtx, p: Piece, g: RoofGeo, K: RoofKeys) {
  const r = g.r, k = p.strip!, y = c.y + WALL_H, R0 = new R(p.i, 7);
  const ax = g.rf.axis;
  const box = (key: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, grain: 'x' | 'y' | 'z' = 'x', tint = 1) =>
    sbox(b.g(key), new THREE.Matrix4(), x0, x1, y0, y1, z0, z1, b.o(key, grain, tint, [R0.range(0, 2), R0.range(0, 2)]));
  // the strip in world: along-ridge [s0, s1], across [c0, c1] (to the walls' outer faces)
  const s0 = (ax === 'x' ? r.x : r.z) + k, s1 = s0 + 1;
  const c0 = (ax === 'x' ? r.z : r.x) - 0.15, c1 = (ax === 'x' ? r.z + r.d : r.x + r.w) + 0.15;
  // closed ends overhang the wall; a wing's open end stops where the main slab's edge already covers it
  const last = k === g.rf.len - 1;
  const ext0 = (p.gable ?? []).includes(0) ? 0.15 : k === 0 && g.rf.open[0] ? -0.15 : 0;
  const ext1 = (p.gable ?? []).includes(1) ? 0.15 : last && g.rf.open[1] ? -0.15 : 0;
  const B = (key: string, sa: number, sb: number, ca: number, cb: number, y0: number, y1: number, tint = 1) =>
    ax === 'x' ? box(key, sa, sb, y0, y1, ca, cb, 'x', tint) : box(key, ca, cb, y0, y1, sa, sb, 'z', tint);
  b.begin(p.i, 0.25);
  B(K.deck, s0 - ext0, s1 + ext1, c0, c1, y, y + 0.22, R0.range(0.92, 1.04));
  b.begin(p.i, 0.2);
  // parapet coping on both long edges, and the closed ends
  // (not across a wing's junction: the two slabs run on as one roof there)
  if (!wingOnSide(c, g, 0, s0, s1)) B(K.trim, s0 - ext0, s1 + ext1, c0, c0 + 0.2, y + 0.22, y + 0.42, 0.95);
  if (!wingOnSide(c, g, 1, s0, s1)) B(K.trim, s0 - ext0, s1 + ext1, c1 - 0.2, c1, y + 0.22, y + 0.42, 0.95);
  if (ext0 > 0) B(K.trim, s0 - ext0, s0 - ext0 + 0.2, c0, c1, y + 0.22, y + 0.42, 0.95);
  if (ext1 > 0) B(K.trim, s1 + ext1 - 0.2, s1 + ext1, c0, c1, y + 0.22, y + 0.42, 0.95);
  // a scupper spout through the parapet on the first strip
  if (k === 0) B('purlin', s0 + 0.4, s0 + 0.6, c1 - 0.05, c1 + 0.25, y + 0.24, y + 0.3);
}

function gableInfill(b: Build, c: KitCtx, p: Piece, g: RoofGeo, end: 0 | 1, K: RoofKeys) {
  const F = gableMatrix(g, end, c.y), span = g.rf.span, rise = g.rise, t = g.tan;
  const [zo, zi] = K.gableDepth;
  const R0 = new R(p.i, end, 9);
  // studs behind (timber styles)
  if (K.gableStyle === 'boards') {
    b.begin(p.i, 0.25);
    for (let a = 0.5; a < span; a += 0.5) {
      const h = Math.min(a, span - a) * t - 0.02;
      if (h < 0.12) continue;
      sbox(b.g('stud'), F, a - 0.025, a + 0.025, WALL_H, WALL_H + h, 0, 0.1, b.o('stud', 'y', R0.range(0.85, 1.05)));
    }
  }
  const band = K.gableStyle === 'boards' ? 0.17 : K.gableStyle === 'courses' ? 0.3 : 0.6;
  const over = K.gableStyle === 'boards' ? 0.03 : 0;
  for (let h0 = 0, j = 0; h0 < rise - 0.02; h0 += band, j++) {
    if (j % 2 === 0) b.begin(p.i, 0.2);
    const h1 = Math.min(rise, h0 + band + over);
    const a00 = h0 / t, a01 = span - h0 / t, a10 = h1 / t, a11 = span - h1 / t;
    const pts: [number, number][] = h1 >= rise - 1e-3 ? [[a00, WALL_H + h0], [a01, WALL_H + h0], [span / 2, WALL_H + rise]] : [[a00, WALL_H + h0], [a01, WALL_H + h0], [a11, WALL_H + h1], [a10, WALL_H + h1]];
    const lap = K.gableStyle === 'boards' ? (j % 2) * 0.006 : 0;
    b.g(K.gable).prism(pts, zi - zo, at(F, 0, 0, (zo + zi) / 2 - lap), { rep: b.rep(K.gable), grain: 'x', tint: R0.range(0.85, 1.05), off: [K.gableStyle === 'boards' ? R0.range(0, 2) : 0, 0] });
  }
}

// ------------------------------------------------------------------ floors
const FLOOR_KEY: Record<FloorId, string> = { plank: 'f_plank', brick: 'f_brick', sheet: 'f_sheet', concrete: 'f_conc', steel: 'f_steel' };
export function floorStrip(b: Build, c: KitCtx, p: Piece, r: Rect) {
  const fl = c.plan.floor ?? 'plank', key = FLOOR_KEY[fl], z0 = r.z + p.strip!, y = c.y, R0 = new R(p.i, 13);
  const box = (k: string, x0: number, x1: number, y0: number, y1: number, za: number, zb: number, tint = 1, grain: 'x' | 'z' = 'x') => sbox(b.g(k), new THREE.Matrix4(), x0, x1, y0, y1, za, zb, b.o(k, grain, tint, [R0.range(0, 4), R0.range(0, 4)]));
  // the floor runs under the walls' inner members to the outline (hidden in the sill), so strips meet in L and T rooms
  const x0 = r.x, x1 = r.x + r.w, za = z0, zb = z0 + 1;
  if (fl === 'plank') {
    // joists under, boards across them
    b.begin(p.i, 0.15);
    for (let x = x0 + 0.3; x < x1; x += 0.6) box('sill', x - 0.025, x + 0.025, y + 0.02, y + 0.13, za, zb, 0.8, 'z');
    const n = Math.max(2, Math.round((zb - za) / 0.15));
    for (let j = 0; j < n; j++) {
      if (j % 3 === 0) b.begin(p.i, 0.15);
      const a = za + ((zb - za) * j) / n + 0.002, bb = za + ((zb - za) * (j + 1)) / n - 0.002;
      box(key, x0, x1, y + 0.13, y + 0.155, a, bb, R0.range(0.85, 1.05));
    }
  } else {
    b.begin(p.i, 0.15);
    for (let x = x0; x < x1 - 1e-3; x += 1) box(key, x, Math.min(x1, x + 1) - 0.004, y + 0.02, y + (fl === 'concrete' ? 0.16 : 0.12), za, zb - 0.004, R0.range(0.9, 1.04));
  }
}

// ------------------------------------------------------------------ openings
/** the door leaf, window or port fitted in its hole (the frame and casings come with the wall's frame and cladding) */
export function opening(b: Build, c: KitCtx, p: Piece, s: Seg, kind: OpeningKind, F: THREE.Matrix4, look: { wood: boolean; frameKey: string; zOut: number }) {
  const H = HOLES[kind], R0 = new R(p.i, 21);
  const box = (k: string, a0: number, a1: number, y0: number, y1: number, z0: number, z1: number, grain: 'x' | 'y' | 'z' = 'x', tint = 1, faces?: string) => sbox(b.g(k), F, a0, a1, y0, y1, z0, z1, b.o(k, grain, tint, [R0.range(0, 3), R0.range(0, 3)], faces));
  const zo = look.zOut;
  if (kind === 'door') {
    const a0 = H.a0 + 0.008, a1 = H.a1 - 0.008, y0 = H.y0 + 0.01, y1 = H.y1 - 0.008, w = a1 - a0;
    if (look.wood) {
      // ledged and braced: vertical boards, three ledges and two braces on the outside, strap hinges, a pull and a latch
      b.begin(p.i, 0.35);
      const nb = 5;
      for (let j = 0; j < nb; j++) box('board', a0 + (w * j) / nb + 0.002, a0 + (w * (j + 1)) / nb - 0.002, y0, y1, zo + 0.012, zo + 0.034, 'y', R0.range(0.82, 1.02));
      b.begin(p.i, 0.25);
      const ledges = [y0 + 0.2, (y0 + y1) / 2, y1 - 0.22];
      for (const ly of ledges) box('trim', a0 + 0.03, a1 - 0.03, ly - 0.07, ly + 0.07, zo - 0.012, zo + 0.012, 'x', 0.8);
      for (let k = 0; k < 2; k++) {
        const ya = ledges[k] + 0.07, yb = ledges[k + 1] - 0.07, len = Math.hypot(w - 0.16, yb - ya), ang = Math.atan2(yb - ya, w - 0.16);
        // braces rise away from the hinge side
        const M = at(F, (a0 + a1) / 2, (ya + yb) / 2, zo, 0, 0, ang);
        sbox(b.g('trim'), M, -len / 2, len / 2, -0.055, 0.055, -0.011, 0.011, b.o('trim', 'x', 0.75));
      }
      b.begin(p.i, 0.15);
      for (const ly of [ledges[0], ledges[2]]) {
        box('iron', a0 - 0.02, a0 + w * 0.55, ly - 0.022, ly + 0.022, zo - 0.019, zo - 0.012, 'x', 1);
        b.g('iron').cyl(0.016, 0.1, 6, at(F, a0 - 0.012, ly, zo - 0.004), b.o('iron', 'y'));
        for (const ba of [0.08, 0.2, 0.32]) box('nail', a0 + ba - 0.01, a0 + ba + 0.01, ly - 0.01, ly + 0.01, zo - 0.023, zo - 0.019, 'x', 1, 'z');
      }
      // the D pull at handle height (1.1 m) and the thumb latch bar
      box('iron', a1 - 0.1, a1 - 0.085, 1.0, 1.2, zo - 0.07, zo - 0.055, 'y');
      box('iron', a1 - 0.1, a1 - 0.085, 1.0, 1.012, zo - 0.07, zo - 0.012, 'z');
      box('iron', a1 - 0.1, a1 - 0.085, 1.188, 1.2, zo - 0.07, zo - 0.012, 'z');
      box('iron', a1 - 0.2, a1 + 0.06, 1.28, 1.3, zo - 0.02, zo - 0.012, 'x');
    } else {
      // a steel door: a pressed panel in a steel frame, three butt hinges, a lever at 1.1 m, a kick plate
      b.begin(p.i, 0.35);
      box('plate', a0, a1, y0, y1, zo + 0.005, zo + 0.045, 'y', R0.range(0.9, 1));
      box('beam', a0 + 0.08, a1 - 0.08, y0 + 0.12, y0 + 0.9, zo - 0.004, zo + 0.005, 'y', 0.9, 'z');
      box('beam', a0 + 0.08, a1 - 0.08, y0 + 1.05, y1 - 0.12, zo - 0.004, zo + 0.005, 'y', 0.9, 'z');
      b.begin(p.i, 0.15);
      for (const hy of [y0 + 0.25, (y0 + y1) / 2, y1 - 0.25]) b.g('iron').cyl(0.014, 0.12, 6, at(F, a0 - 0.006, hy, zo + 0.004), b.o('iron', 'y'));
      box('iron', a1 - 0.12, a1 - 0.06, 1.05, 1.15, zo - 0.012, zo + 0.005, 'y');
      box('iron', a1 - 0.22, a1 - 0.07, 1.085, 1.11, zo - 0.045, zo - 0.025, 'x');
      box('iron', a1 - 0.08, a1 - 0.065, 1.09, 1.105, zo - 0.03, zo - 0.01, 'z');
      box('purlin', a0 + 0.02, a1 - 0.02, y0, y0 + 0.2, zo - 0.004, zo + 0.006, 'x', 0.85, 'z');
    }
  } else if (kind === 'window') {
    // lining, sill, glazing behind a cross of glazing bars
    b.begin(p.i, 0.25);
    const fk = look.frameKey;
    box(fk, H.a0, H.a1, H.y0 - 0.005, H.y0 + 0.04, zo, 0.1, 'x', 0.95);
    box(fk, H.a0, H.a1, H.y1 - 0.04, H.y1 + 0.005, zo, 0.1, 'x', 0.95);
    box(fk, H.a0, H.a0 + 0.045, H.y0, H.y1, zo, 0.1, 'y', 0.95);
    box(fk, H.a1 - 0.045, H.a1, H.y0, H.y1, zo, 0.1, 'y', 0.95);
    box(fk, H.a0 - 0.06, H.a1 + 0.06, H.y0 - 0.045, H.y0, zo - 0.08, 0.12, 'x', 0.85);
    b.begin(p.i, 0.15);
    box('glass', H.a0 + 0.04, H.a1 - 0.04, H.y0 + 0.04, H.y1 - 0.04, 0.03, 0.036, 'x', 1);
    box(fk, (H.a0 + H.a1) / 2 - 0.016, (H.a0 + H.a1) / 2 + 0.016, H.y0 + 0.04, H.y1 - 0.04, 0.0, 0.03, 'y', 0.9);
    box(fk, H.a0 + 0.04, H.a1 - 0.04, (H.y0 + H.y1) / 2 - 0.016, (H.y0 + H.y1) / 2 + 0.016, 0.0, 0.03, 'x', 0.9);
  } else {
    // a wall port: a steel collar round the hole, rubber strip curtain for the belt to push through
    b.begin(p.i, 0.25);
    box('beam', H.a0 - 0.06, H.a1 + 0.06, H.y1, H.y1 + 0.06, zo - 0.04, 0.12, 'x');
    box('beam', H.a0 - 0.06, H.a0, H.y0 - 0.05, H.y1, zo - 0.04, 0.12, 'y');
    box('beam', H.a1, H.a1 + 0.06, H.y0 - 0.05, H.y1, zo - 0.04, 0.12, 'y');
    box('beam', H.a0, H.a1, H.y0 - 0.05, H.y0, zo - 0.04, 0.12, 'x', 0.8);
    for (const a of [H.a0 - 0.03, H.a1 + 0.03]) for (const yy of [H.y0 + 0.1, H.y1 - 0.06]) box('nail', a - 0.012, a + 0.012, yy - 0.012, yy + 0.012, zo - 0.05, zo - 0.04, 'x', 1, 'z');
    b.begin(p.i, 0.1);
    const ns = 6, w = (H.a1 - H.a0) / ns;
    for (let j = 0; j < ns; j++) box('rubber', H.a0 + j * w + 0.004, H.a0 + (j + 1) * w - 0.004, H.y0 + 0.02, H.y1, zo - 0.012, zo - 0.006, 'y', R0.range(0.8, 1));
  }
}
