// BEASTS in the game: the pen and lab furniture as factory buildings (factory/defs.ts registerBuilding), so they go
// through the BUILD catalogue, the construction sites and the haulers like every machine, and the rooms classifier
// counts them by their def id (rooms/classify.ts: trough, straw_bed, nest, sampler, sequencer, splice_rig,
// implant_table). Their behaviour is the ranch's (beasts/ranch.ts reads them every tick); these hooks only keep the
// room contents in step and say what each one is doing in the inspector.
//   Trough       fodder, hauled in (wants up to 24); the pen's beasts eat from it
//   Straw Bed    one beast sleeps in it (2 min fills rest)
//   Nest         a Breeding Pen's nest: the mother gives birth in it
//   Shearing Post a Wool beast with a grown fleece is clipped on it (4 s), the wool into its sack ('work', 'head', 'out')
//   Cage Trap    6 planks + 2 rods, baited with 2 fodder: a medium or smaller wild beast that comes for the bait is
//                shut in; the pod's drone leads it to a pen (robot/lead.ts)
//   Sampler      takes a tissue sample from a beast (10 s, -10 mood) or 3 from a carcass
//   Sequencer    a sample (+ reagent) into a gene vial for one slot (40 s), in the order the Splice Rig queued
//   Splice Rig   holds the vials for a pairing (the LAB slot's screen, beasts/ui/rig.ts)
//   Implant Table one beast at a time: 30 s on the table, 60 s rest (a Clinic: -30% / -50%)
// Models: the factory's geometry kit (planks, straps, bolts, steel, glass) at one texel tile per metre; the Blender
// versions come with the art-bio task (R4) through the same kinds.
import { FDEFS, registerBuilding, type FDef } from '../factory/defs';
import { MG } from '../factory/models';
import { L } from '../factory/tex';
import { ITEMS } from '../factory/items';
import { registerContent } from '../rooms/classify';
import * as THREE from 'three';
import { GLB_NODE_POSE } from '../factory/glbMachines';

type V3 = [number, number, number];
/** an item id if the catalogue has it, else a stand-in that does */
export const itemOr = (id: string, ...fb: string[]) => (ITEMS[id] ? id : fb.find((f) => ITEMS[f]) ?? id);
export const FODDER = () => itemOr('fodder', 'feed');
export const SAMPLE = () => itemOr('tissue_sample', 'tissue');
export const REAGENT = () => (ITEMS.reagent ? 'reagent' : null);
export const VIAL = () => (ITEMS.gene_vial ? 'gene_vial' : null);
export const ROD = () => itemOr('iron_rod', 'rod');

// ------------------------------------------------------------------------------------------------ models
const plankBox = (m: MG, c: V3, s: V3, o: { ry?: number } = {}) => m.bbox(c, s, L.WOOD, { b: 0.008, ry: o.ry });
/** a straw heap: layered flattened discs in cream and moss, with stray stalks */
function straw(m: MG, x: number, y: number, z: number, w: number, d: number, h: number) {
  for (let k = 0; k < 4; k++) {
    const kx = Math.sin(k * 2.3) * w * 0.08, kz = Math.cos(k * 1.7) * d * 0.08, r = (Math.min(w, d) / 2) * (1 - k * 0.16);
    m.cyl([x + kx, y + k * h * 0.22, z + kz], r, h * 0.3, k & 1 ? L.CREAM : L.MOSS, { r1: r * 0.82, n: 9, facet: true });
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, rr = Math.min(w, d) * 0.42;
    m.rod([x + Math.cos(a) * rr * 0.5, y + h * 0.6, z + Math.sin(a) * rr * 0.5], [x + Math.cos(a) * rr * 1.05, y + h * 0.15, z + Math.sin(a) * rr * 1.05], 0.008, L.CREAM, { n: 3 });
  }
}
const MODELS: Record<string, (m: MG) => void> = {
  // a low plank frame on four stub legs, nailed corners, heaped straw and a folded horse blanket
  straw_bed: (m) => {
    for (const x of [-0.85, 0.85]) for (const z of [-0.4, 0.4]) m.bbox([x, 0.07, z], [0.1, 0.14, 0.1], L.WOOD, { b: 0.01 });
    for (const z of [-0.44, 0.44]) plankBox(m, [0, 0.2, z], [1.9, 0.14, 0.05]);
    for (const x of [-0.93, 0.93]) plankBox(m, [x, 0.2, 0], [0.05, 0.14, 0.9]);
    for (let i = -3; i <= 3; i++) m.box([i * 0.26, 0.13, 0], [0.22, 0.03, 0.84], L.WOOD);
    for (const x of [-0.93, 0.93]) for (const z of [-0.44, 0.44]) { m.box([x, 0.2, z], [0.08, 0.16, 0.08], L.RUST, { sharp: true }); m.bolt([x + Math.sign(x) * 0.042, 0.22, z], [Math.sign(x), 0, 0], 0.012); }
    straw(m, -0.1, 0.17, 0, 1.6, 0.78, 0.26);
    // the blanket over the foot, striped
    m.bbox([0.62, 0.36, 0], [0.5, 0.06, 0.86], L.RED, { b: 0.012 });
    for (const x of [0.48, 0.76]) m.box([x, 0.395, 0], [0.05, 0.012, 0.86], L.CREAM, { sharp: true });
  },
  // a woven nest bowl of straw in a plank box, a tin hood on two posts against the wind, a water dish
  nest: (m) => {
    m.bbox([0, 0.05, 0], [1.9, 0.1, 1.9], L.CONCRETE, { b: 0.02 });
    for (const s of [-1, 1]) { plankBox(m, [s * 0.86, 0.3, 0], [0.06, 0.4, 1.7]); plankBox(m, [0, 0.3, s * 0.86], [1.7, 0.4, 0.06]); }
    for (const x of [-0.86, 0.86]) for (const z of [-0.86, 0.86]) { m.box([x, 0.3, z], [0.1, 0.44, 0.1], L.WOOD); m.box([x, 0.42, z], [0.12, 0.05, 0.12], L.RUST, { sharp: true }); }
    // the bowl: rings of twisted straw rope narrowing to a hollow
    for (let k = 0; k < 4; k++) m.cyl([0, 0.12 + k * 0.08, 0], 0.72 - k * 0.04, 0.09, L.CREAM, { r1: 0.74 - k * 0.04, n: 14, open: true });
    m.cyl([0, 0.12, 0], 0.66, 0.06, L.MOSS, { n: 12 });
    for (let i = 0; i < 14; i++) { const a = i * 0.45; m.rod([Math.cos(a) * 0.5, 0.42, Math.sin(a) * 0.5], [Math.cos(a + 0.6) * 0.78, 0.2, Math.sin(a + 0.6) * 0.78], 0.01, L.CREAM, { n: 3 }); }
    // the hood: two posts at the back, a corrugated sheet sloping forward
    for (const x of [-0.8, 0.8]) m.box([x, 0.82, -0.84], [0.08, 1.24, 0.08], L.WOOD);
    m.box([0, 1.36, -0.45], [1.8, 0.03, 0.95], L.RUST, { rx: 0.32, sharp: true });
    for (let i = 0; i < 9; i++) m.box([-0.8 + i * 0.2, 1.38, -0.45], [0.03, 0.025, 0.95], L.RUST, { rx: 0.32, sharp: true });
    m.box([0, 1.28, -0.86], [1.7, 0.06, 0.06], L.WOOD);
    m.cyl([0.62, 0.15, 0.62], 0.16, 0.08, L.STEEL, { n: 12, open: true }); m.cyl([0.62, 0.13, 0.62], 0.14, 0.02, L.PANE, { n: 12 });
  },
  // the shearing stand (until art-bio's .glb arrives): a plank platform, two posts and a rail along x, a neck bail at
  // the +x end, a wool sack hung on a hook at the -x end
  shearing_post: (m) => {
    plankBox(m, [0, 0.08, 0], [1.9, 0.16, 1.3]);
    for (let i = -3; i <= 3; i++) m.box([i * 0.26, 0.17, 0], [0.22, 0.02, 1.26], L.WOOD);
    for (const z of [-0.55, 0.55]) { m.box([0.85, 0.75, z], [0.1, 1.3, 0.1], L.WOOD); m.box([-0.85, 0.55, z], [0.1, 0.9, 0.1], L.WOOD); plankBox(m, [0, 0.85, z], [1.8, 0.1, 0.06]); }
    // the bail: two steel uprights and a crossbar the neck rests in
    for (const z of [-0.14, 0.14]) m.box([0.92, 1.1, z], [0.05, 0.9, 0.05], L.STEEL, { sharp: true });
    m.box([0.92, 1.42, 0], [0.06, 0.06, 0.5], L.RUST, { sharp: true }); m.box([0.92, 0.95, 0], [0.06, 0.08, 0.5], L.GUN, { sharp: true });
    // the sack on its hook
    m.box([-0.92, 1.25, 0], [0.05, 0.3, 0.05], L.STEEL, { sharp: true });
    m.bbox([-0.92, 0.85, 0], [0.42, 0.6, 0.4], L.CREAM, { b: 0.08 });
  },
  // the cage: a plank sill frame, steel rod bars on all sides, a drop door in runners with its trip line, a bait
  // dish inside, a carrying handle on top
  cage_trap: (m) => {
    const W = 1.8, D = 1.8, H = 1.3;
    for (const s of [-1, 1]) { plankBox(m, [s * W / 2, 0.08, 0], [0.12, 0.16, D]); plankBox(m, [0, 0.08, s * D / 2], [W, 0.16, 0.12]); }
    for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) { m.box([x, H / 2 + 0.08, z], [0.1, H, 0.1], L.WOOD); m.bolt([x, 0.12, z + Math.sign(z) * 0.06], [0, 0, Math.sign(z)], 0.014); }
    for (const s of [-1, 1]) { plankBox(m, [s * W / 2, H + 0.08, 0], [0.1, 0.1, D]); plankBox(m, [0, H + 0.08, s * D / 2], [W, 0.1, 0.1]); }
    // bars: sides and back
    for (let i = 1; i < 9; i++) { const t = -D / 2 + (i * D) / 9; for (const s of [-1, 1]) m.rod([s * W / 2, 0.16, t], [s * W / 2, H + 0.04, t], 0.016, L.STEEL, { n: 5 }); }
    for (let i = 1; i < 9; i++) { const t = -W / 2 + (i * W) / 9; m.rod([t, 0.16, -D / 2], [t, H + 0.04, -D / 2], 0.016, L.STEEL, { n: 5 }); }
    for (const y of [0.55, 0.95]) { for (const s of [-1, 1]) m.box([s * W / 2, y, 0], [0.04, 0.04, D], L.STEEL); m.box([0, y, -D / 2], [W, 0.04, 0.04], L.STEEL); }
    // the roof slats and handle
    for (let i = -3; i <= 3; i++) m.box([i * 0.25, H + 0.14, 0], [0.04, 0.03, D], L.STEEL, { sharp: true });
    m.rod([-0.3, H + 0.15, 0], [-0.3, H + 0.32, 0], 0.02, L.GUN); m.rod([0.3, H + 0.15, 0], [0.3, H + 0.32, 0], 0.02, L.GUN); m.rod([-0.3, H + 0.32, 0], [0.3, H + 0.32, 0], 0.025, L.GUN);
    // the door runners and the door (raised: set), its latch and the trip line to the bait pan
    for (const x of [-0.5, 0.5]) m.box([x, H / 2 + 0.3, D / 2 + 0.05], [0.06, H + 0.5, 0.05], L.GUN);
    m.bbox([0, H + 0.3, D / 2 + 0.07], [0.94, 0.62, 0.04], L.WOOD, { b: 0.008 });
    for (const y of [H + 0.1, H + 0.5]) m.box([0, y, D / 2 + 0.095], [0.92, 0.05, 0.012], L.RUST, { sharp: true });
    m.box([0, H + 0.62, D / 2 + 0.05], [0.16, 0.08, 0.1], L.BRASS);
    m.cable([0, H + 0.6, D / 2], [0, 0.32, -0.3], 0.05, 0.006, L.CREAM, 5);
    m.cyl([0, 0.2, -0.3], 0.2, 0.06, L.STEEL, { n: 12, open: true }); m.cyl([0, 0.22, -0.3], 0.17, 0.05, L.MOSS, { r1: 0.06, n: 8, facet: true });
    m.box([0, 0.17, -0.3], [0.5, 0.02, 0.06], L.GUN);
  },
  // a steel operating table on a pedestal, padded top with leather straps, a jointed lamp arm, a tool tray, a
  // cable reel and a welding set on a trolley at the foot
  implant_table: (m) => {
    m.bbox([0, 0.05, 0], [2.9, 0.1, 1.9], L.CONCRETE, { b: 0.02 });
    m.cyl([0, 0.4, 0], 0.18, 0.6, L.GUN, { n: 12 }); m.cyl([0, 0.12, 0], 0.4, 0.06, L.GUN, { n: 12 });
    m.bbox([0, 0.78, 0], [2.0, 0.12, 0.9], L.STEEL, { b: 0.03 });
    m.bbox([0, 0.88, 0], [1.9, 0.08, 0.8], L.OLIVE, { b: 0.02 });
    for (const x of [-0.5, 0.1, 0.65]) { m.box([x, 0.93, 0], [0.12, 0.02, 0.84], L.RUST, { sharp: true }); for (const z of [-0.42, 0.42]) m.box([x, 0.86, z], [0.14, 0.12, 0.02], L.BRASS, { sharp: true }); }
    m.bolts([-0.95, 0.78, 0.46], [0.95, 0.78, 0.46], 6, [0, 0, 1], 0.014);
    // the lamp: a column at the head, two arm links, the dish with its glass and a glow
    m.cyl([-1.15, 0.9, -0.55], 0.06, 1.7, L.GUN, { n: 10 });
    m.rod([-1.15, 1.74, -0.55], [-0.6, 1.95, -0.3], 0.035, L.GUN); m.rod([-0.6, 1.95, -0.3], [-0.2, 1.75, -0.05], 0.03, L.GUN);
    m.cyl([-0.2, 1.68, -0.05], 0.22, 0.14, L.CREAM, { r1: 0.1, n: 14 }); m.cyl([-0.2, 1.6, -0.05], 0.19, 0.02, L.LAMP, { n: 14, glow: 1 });
    // the tray on a stand with tools on it
    m.cyl([0.9, 0.5, -0.75], 0.03, 0.9, L.STEEL, { n: 8 }); m.bbox([0.9, 0.97, -0.75], [0.5, 0.04, 0.32], L.STEEL, { b: 0.008 });
    for (let i = 0; i < 4; i++) m.box([0.72 + i * 0.12, 1.0, -0.75], [0.025, 0.02, 0.22], i & 1 ? L.BRASS : L.STEEL, { sharp: true });
    // the welding set: a trolley with a gas bottle, a gauge, the cable coiled to the torch
    m.bbox([1.15, 0.35, 0.55], [0.5, 0.5, 0.4], L.HAZARD, { b: 0.015 }); m.gauge([1.15, 0.5, 0.76], 0.06);
    m.cyl([1.15, 0.85, 0.48], 0.1, 0.6, L.RED, { n: 10 }); m.cyl([1.15, 1.17, 0.48], 0.04, 0.06, L.BRASS, { n: 8 });
    m.cyl([0.75, 0.32, 0.72], 0.16, 0.1, L.INK, { axis: 'x', n: 12 });
    m.cable([1.0, 0.5, 0.7], [0.6, 0.88, 0.42], 0.18, 0.016, L.INK, 6);
    m.vent([1.15, 0.35, 0.34], 0.3, 0.2, Math.PI);
  },
  // a gantry over a bench: two clamp cradles, the vial carousel in its glass bell, a magnifier head on rails, the
  // gene readout on the back panel
  splice_rig: (m) => {
    m.bbox([0, 0.05, 0], [1.9, 0.1, 1.9], L.CONCRETE, { b: 0.02 });
    m.bbox([0, 0.45, 0.1], [1.7, 0.7, 1.1], L.GUN, { b: 0.02 });
    m.bbox([0, 0.83, 0.1], [1.78, 0.06, 1.18], L.STEEL, { b: 0.01 });
    for (const x of [-0.82, 0.82]) m.box([x, 1.35, -0.6], [0.1, 1.9, 0.1], L.GUN);
    m.box([0, 2.25, -0.6], [1.74, 0.12, 0.12], L.GUN); m.band([0, 2.25, -0.53], [1.6, 0.06, 0.01]);
    // the back panel with the readout and lamps
    m.bbox([0, 1.45, -0.62], [1.5, 0.9, 0.06], L.OLIVE, { b: 0.01 });
    m.box([0, 1.55, -0.585], [1.0, 0.45, 0.02], L.TEAL, { glow: 1 });
    for (let i = 0; i < 11; i++) m.box([-0.45 + i * 0.09, 1.42 + ((i * 7) % 5) * 0.05, -0.574], [0.05, 0.04 + ((i * 3) % 4) * 0.03, 0.008], L.LAMP, { glow: 1 });
    for (let i = 0; i < 5; i++) m.led([-0.6 + i * 0.3, 1.12, -0.58], i % 2 === 0);
    // the carousel in its bell jar
    m.cyl([0, 0.9, 0.2], 0.32, 0.06, L.BRASS, { n: 16 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m.cyl([Math.cos(a) * 0.22, 1.02, 0.2 + Math.sin(a) * 0.22], 0.035, 0.22, i % 3 === 0 ? L.TEAL : i % 3 === 1 ? L.RED : L.MOSS, { n: 8, glow: 1 }); }
    m.cyl([0, 1.15, 0.2], 0.34, 0.5, L.PANE, { n: 16 }); m.cyl([0, 1.42, 0.2], 0.12, 0.08, L.BRASS, { n: 12 });
    // the clamp cradles for the parents' samples, left and right
    for (const s of [-1, 1]) { m.bbox([s * 0.62, 0.95, 0.35], [0.3, 0.14, 0.3], L.STEEL, { b: 0.01 }); m.cyl([s * 0.62, 1.12, 0.35], 0.08, 0.22, L.PANE, { n: 10 }); m.box([s * 0.62, 1.04, 0.35], [0.36, 0.04, 0.05], L.BRASS); }
    // the magnifier head on the gantry
    m.bbox([0.2, 2.06, -0.32], [0.3, 0.26, 0.5], L.OLIVE, { b: 0.012 }); m.cyl([0.2, 1.82, -0.18], 0.07, 0.34, L.GUN, { n: 10 }); m.cyl([0.2, 1.64, -0.18], 0.1, 0.04, L.PANE, { n: 12 });
    m.cable([0.2, 2.18, -0.5], [0.8, 2.3, -0.62], 0.08, 0.014, L.INK, 5);
  },
  // a bench with a sample gun in its holster, a chilled sample box (frost on the lid), sharps tin and swabs
  sampler: (m) => {
    m.bbox([0, 0.42, 0], [0.9, 0.06, 0.8], L.WOOD, { b: 0.01 });
    for (const x of [-0.4, 0.4]) for (const z of [-0.34, 0.34]) m.box([x, 0.2, z], [0.06, 0.4, 0.06], L.GUN);
    m.box([0, 0.14, 0], [0.8, 0.03, 0.7], L.GUN);
    m.bbox([-0.18, 0.6, -0.1], [0.42, 0.3, 0.36], L.CREAM, { b: 0.015 }); m.box([-0.18, 0.76, -0.1], [0.44, 0.03, 0.38], L.PANE);
    m.box([-0.18, 0.62, 0.09], [0.12, 0.05, 0.02], L.TEAL, { glow: 1 });
    // the gun: a pistol grip, the barrel with its glass vial, the needle
    m.bbox([0.25, 0.5, 0.16], [0.1, 0.12, 0.3], L.GUN, { b: 0.01 }); m.box([0.25, 0.46, 0.08], [0.06, 0.16, 0.06], L.OLIVE, { rx: 0.4 });
    m.cyl([0.25, 0.56, 0.28], 0.025, 0.12, L.PANE, { axis: 'z', n: 8 }); m.rod([0.25, 0.56, 0.34], [0.25, 0.56, 0.42], 0.004, L.STEEL, { n: 3 });
    m.cyl([0.3, 0.5, -0.24], 0.06, 0.14, L.RED, { n: 10 });
    for (let i = 0; i < 3; i++) m.cyl([0.05 + i * 0.07, 0.47, -0.28], 0.018, 0.06, L.CREAM, { n: 6 });
  },
  // a cabinet sequencer: a glass-front carousel of vials turning, a reagent rack, a punched-tape readout spilling
  // onto the floor, vents and a hand crank
  sequencer: (m) => {
    m.bbox([0, 0.05, 0], [1.9, 0.1, 0.95], L.CONCRETE, { b: 0.02 });
    m.bbox([-0.35, 0.8, 0], [1.1, 1.4, 0.8], L.OLIVE, { b: 0.025 });
    m.box([-0.35, 0.95, 0.405], [0.8, 0.8, 0.02], L.PANE);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) m.cyl([-0.65 + i * 0.12, 0.66 + r * 0.26, 0.3], 0.03, 0.16, (i + r) % 3 === 0 ? L.TEAL : (i + r) % 3 === 1 ? L.RED : L.MOSS, { n: 8, glow: 1 });
    m.vent([-0.35, 0.3, 0.41], 0.7, 0.2); m.label([-0.35, 1.42, 0.41], 0.6, 0.12, 'RESEARCH');
    m.gauge([0.05, 1.3, 0.41], 0.05); m.led([-0.75, 1.36, 0.41], true); m.led([-0.68, 1.36, 0.41], false);
    // the readout desk and its tape
    m.bbox([0.55, 0.55, 0.05], [0.7, 0.9, 0.7], L.GUN, { b: 0.02 }); m.box([0.55, 1.02, 0.05], [0.72, 0.04, 0.72], L.STEEL);
    m.box([0.55, 0.95, 0.41], [0.4, 0.12, 0.02], L.TEAL, { glow: 1 });
    m.box([0.55, 0.62, 0.45], [0.18, 0.7, 0.008], L.CREAM, { rx: -0.12, sharp: true }); m.box([0.55, 0.12, 0.62], [0.18, 0.006, 0.3], L.CREAM, { sharp: true });
    // the reagent rack on top
    m.bbox([0.55, 1.12, -0.1], [0.6, 0.16, 0.3], L.WOOD, { b: 0.008 });
    for (let i = 0; i < 4; i++) { m.cyl([0.33 + i * 0.15, 1.28, -0.1], 0.05, 0.18, i & 1 ? L.BRASS : L.PANE, { n: 10 }); m.cyl([0.33 + i * 0.15, 1.4, -0.1], 0.022, 0.05, L.INK, { n: 6 }); }
    m.cyl([0.95, 0.75, 0.05], 0.08, 0.06, L.GUN, { axis: 'x', n: 10 }); m.rod([0.98, 0.75, 0.05], [1.02, 0.65, 0.18], 0.014, L.GUN);
  },
};

// ------------------------------------------------------------------------------------------------ registration
// the Cage Trap's drop door (the Blender model's node 'door', raised): it falls 1.1 m when the trap shuts (a quarter
// second, accelerating) and is wound back up over a second when the cage is emptied (beasts/ranch.ts traps / shut)
const DOOR_DROP = 1.1, _door = new THREE.Matrix4();
const doors = new Map<number, { shut: boolean; t: number }>();
const clock = () => performance.now() / 1000;
/** the trap's door falls (shut) or is raised (open); a no-op when it already is */
export function trapDoor(id: number, shut: boolean) {
  const d = doors.get(id);
  if (d ? d.shut === shut : !shut) return;
  doors.set(id, { shut, t: clock() });
}
export const trapShut = (id: number) => !!doors.get(id)?.shut;
GLB_NODE_POSE.cage_trap = (b, node) => {
  if (node !== 'door') return null;
  const d = doors.get(b.id); if (!d) return null;
  const k = clock() - d.t;
  const down = d.shut ? Math.min(1, (k / 0.25) ** 2) : 1 - Math.min(1, k / 1.0);
  if (down <= 0) { if (!d.shut) doors.delete(b.id); return null; }
  return _door.makeTranslation(0, -DOOR_DROP * down, 0);
};

export const BIO_KINDS = ['trough', 'straw_bed', 'nest', 'cage_trap', 'shearing_post', 'sampler', 'sequencer', 'splice_rig', 'implant_table'] as const;
export type BioKind = (typeof BIO_KINDS)[number];
type Hooks = NonNullable<FDef['hooks']>;
interface Spec { name: string; w: number; d: number; h: number; cost: Record<string, number>; desc: string; skill: string; input?: FDef['input']; buf?: number; power?: number; solid?: boolean; model?: string; hp?: number }
const SPEC = (): Record<BioKind, Spec> => ({
  trough: { name: 'Trough', w: 2, d: 1, h: 0.8, cost: { plank: 4, [ROD()]: 1 }, skill: 'pen', input: 'all', buf: 24, solid: false, model: 'trough',
    desc: 'A strapped plank trough. Haulers fill it with fodder; the beasts of the room it stands in eat from it. A Pen needs one.' },
  straw_bed: { name: 'Straw Bed', w: 2, d: 3, h: 1.3, cost: { plank: 3, fibre: 4 }, skill: 'pen', solid: false,   // art-bio: a 2 x 3 stall (beasts are cow-sized)
    desc: 'A bedded stall heaped with straw. One beast sleeps here: two minutes fill its rest. A Pen wants one per two beasts.' },
  nest: { name: 'Nest', w: 2, d: 2, h: 1.4, cost: { plank: 4, fibre: 8 }, skill: 'breeding_pen', solid: false,
    desc: 'A straw nest under a tin hood. With a trough and two beds it makes a Breeding Pen: two tame adults there breed.' },
  cage_trap: { name: 'Cage Trap', w: 2, d: 2, h: 1.5, cost: { plank: 6, [ROD()]: 2 }, skill: 'cage_trap', input: 'all', buf: 2, solid: false,
    desc: 'Bait it with 2 fodder. A wild beast of medium size or smaller that comes for the bait is shut in; the pod\'s drone leads it to a pen.' },
  shearing_post: { name: 'Shearing Post', w: 2, d: 2, h: 2.1, cost: { plank: 4, [ROD()]: 1 }, skill: 'pen', solid: false,
    desc: 'A shearing stand with a neck bail. A Wool beast whose fleece has grown walks up, stands in the bail and is clipped (4 s); the wool goes into the sack. Without one it sheds where it stands.' },
  sampler: { name: 'Sampler', w: 1, d: 1, h: 0.9, cost: { iron_plate: 2, glass: 2, [ROD()]: 1 }, skill: 'sampler', power: 1,
    desc: 'Takes a tissue sample from a beast (10 s, it is upset by it) or three from a carcass. The Research Desk and the Sequencer use them.' },
  sequencer: { name: 'Sequencer', w: 2, d: 1, h: 1.5, cost: { iron_plate: 6, copper_wire: 6, glass: 4 }, skill: 'sampler', power: 3,
    desc: 'Turns a tissue sample and a reagent into a gene vial for one body slot (40 s), in the order the Splice Rig queues.' },
  splice_rig: { name: 'Splice Rig', w: 2, d: 2, h: 2.4, cost: { iron_plate: 8, copper_wire: 6, glass: 4 }, skill: 'splice_rig', power: 2,
    desc: 'Loads gene vials into a pairing: each replaces one parent\'s allele as dominant at 74% (a Gene Lab +10%; +10% for each miss since the last one took). Open it from the LAB.' },
  implant_table: { name: 'Implant Table', w: 3, d: 2, h: 2.0, cost: { iron_plate: 6, [ROD()]: 2, copper_wire: 4 }, skill: 'implant_table', power: 1,
    desc: 'The robot installs one implant in one beast: 30 s on the table, then 60 s of rest (a Clinic: -30% and -50%). Removal returns the part.' },
});
let REG = false;
/** register the bio furniture (once). A kind another system already defines keeps its def and only gains the hooks */
export function registerBioFurniture(hooks: (k: BioKind) => Hooks) {
  if (REG) return; REG = true;
  const S = SPEC();
  for (const k of BIO_KINDS) {
    const s = S[k], h = hooks(k), have = FDEFS[k];
    const tags = k === 'straw_bed' ? (['bed'] as const) : k === 'cage_trap' || k === 'shearing_post' ? null : ([k] as const);
    if (tags) registerContent(k, [...tags] as never);
    if (have && k !== 'trough') { have.hooks = { ...have.hooks, ...h, model: have.hooks?.model ?? (MODELS[k] ? MODELS[k] : undefined) }; continue; }
    const cost = Object.fromEntries(Object.entries(s.cost).filter(([id]) => ITEMS[id]));
    registerBuilding({
      kind: k, name: s.name, cat: 'bio', w: s.w, d: s.d, h: s.h, cost, power: s.power ?? 0, hp: s.hp ?? 300, skill: s.skill, desc: s.desc,
      input: s.input ?? 'none', output: 'none', buf: s.buf ?? 20, solid: s.solid ?? true, model: s.model ?? k,
      hooks: { ...h, ...(s.model ? {} : { model: MODELS[k] }) },
    });
  }
}
