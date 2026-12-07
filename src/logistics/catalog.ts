// The build catalogue as the player sees it: ten category tabs (Techtonica-style), each building's place in them,
// and the colony buildings this system adds (processing stations for the real-item chains and decoration), the ROOM
// tool and its openings (DOOR, WINDOW, WALL PORT) and the Field zone (V9 2.7: no premade buildings: rooms are drawn).
// Machines keep their FDEFS definitions (src/factory/defs.ts); this file only sorts and extends them.
//   toolOf(kind)        'room' | 'door' | 'window' | 'port' for the tool entries (factory/build.ts), else null
//   RUN_KINDS           laid as runs of ghost tiles, each a site job of RUN_TILE_S (0.5 s) after delivery
//   workOf(def)         worker-seconds of construction once the materials are on site
import * as THREE from 'three';
import { FDEFS, FKINDS, registerBuilding, type FKind, type FDef } from '../factory/defs';
import type { MG } from '../factory/models';
import { L } from '../factory/tex';
import { lowpixModel } from '../ui/build/vignette';
import { mergeStatic } from '../gfx/mergeStatic';
import { fieldHooks } from '../rooms/field';
import { registerContent } from '../rooms/classify';
import { buildPlantObject, floraSpeciesFor } from '../world/floraObject';
import { registerPosters } from '../art/posters';

export type BuildCat = 'extraction' | 'storage' | 'logistics' | 'processing' | 'power' | 'bio' | 'research' | 'defence' | 'habitat' | 'decor';
export interface CatDef { k: BuildCat; name: string; short: string; key: string }
export const BUILD_CATS: CatDef[] = [
  { k: 'extraction', name: 'Extraction', short: 'EXTRACT', key: 'F1' },
  { k: 'storage', name: 'Storage', short: 'STORAGE', key: 'F2' },
  { k: 'logistics', name: 'Logistics', short: 'LOGISTIC', key: 'F3' },
  { k: 'processing', name: 'Processing', short: 'PROCESS', key: 'F4' },
  { k: 'power', name: 'Power', short: 'POWER', key: 'F5' },
  { k: 'bio', name: 'Bio-engineering', short: 'BIO-ENG', key: 'F6' },
  { k: 'research', name: 'Research', short: 'RESEARCH', key: 'F7' },
  { k: 'defence', name: 'Defence', short: 'DEFENCE', key: 'F8' },
  { k: 'habitat', name: 'Habitat', short: 'HABITAT', key: 'F9' },
  { k: 'decor', name: 'Decoration', short: 'DECOR', key: 'F10' },
];
/** where the older catalogue sections land; single kinds that belong elsewhere are named */
const BY_KIND: Record<string, BuildCat> = {
  pipe: 'logistics', found: 'habitat', wall: 'defence', turret: 'defence', lab: 'research', robotfab: 'processing',
  barracks: 'habitat', depot: 'storage', dam: 'extraction', sluice: 'extraction', pump: 'extraction',
  sprinkler: 'bio', spreader: 'bio', sprayer: 'bio', planter: 'bio', trough: 'bio', pen: 'bio', breeder: 'bio', shed: 'bio',
  research_station: 'research', upgrader: 'research', grav_pole: 'power',
};
const BY_CAT: Record<string, BuildCat> = {
  extract: 'extraction', logistics: 'logistics', production: 'processing', power: 'power', storage: 'storage', eco: 'bio',
  bio: 'bio', special: 'processing', defence: 'defence', research: 'research', habitat: 'habitat', decor: 'decor',
  extraction: 'extraction', processing: 'processing', container: 'storage', containers: 'storage',
};
export function catOf(kind: FKind): BuildCat {
  const d = FDEFS[kind] as FDef & { bcat?: BuildCat };
  return d?.bcat ?? BY_KIND[kind] ?? BY_CAT[d?.cat ?? ''] ?? 'processing';
}
/** buildings in a tab, in catalogue order */
export const kindsIn = (c: BuildCat) => FKINDS.filter((k) => catOf(k) === c && !FDEFS[k]?.hidden);
declare module '../factory/defs' {
  interface FDef {
    /** the build-menu tab (else derived from cat) */
    bcat?: BuildCat;
    /** kept out of the build menu (internal pieces) */
    hidden?: boolean;
    /** worker-seconds of construction work once the materials are on site (else derived from cost and size) */
    work?: number;
    /** the factory-kit stand-in of a building whose world model is a .glb (ghosts, scaffolds, previews) */
    shape?: (m: MG) => void;
  }
}
/** the building's shape as the factory's geometry kit draws it (ghosts, scaffolds, previews): a lowpix building's
 *  stand-in model, else its own model; `key` keeps the two apart in the model cache */
export function shapeOf(kind: FKind): { key: string; hook?: (m: MG) => void } {
  const d = FDEFS[kind] as FDef & { shape?: (m: MG) => void };
  return d?.shape ? { key: kind + ':shape', hook: d.shape } : { key: kind, hook: d?.hooks?.model };
}
/** worker-seconds to raise a building once its materials are delivered */
export function workOf(d: FDef): number {
  if (RUN_KINDS.has(d.kind)) return RUN_TILE_S;
  if (d.work) return d.work;
  const n = Object.values(d.cost).reduce((s: number, v) => s + (v ?? 0), 0);
  return Math.round(Math.max(3, Math.min(90, 2 + n * 0.35 + d.w * d.d * 1.5)));
}

// ------------------------------------------------------------------ models
type V3 = [number, number, number];
/** a gravel pad with a steel kerb, like the Corps machines stand on */
function pad(m: MG, w: number, d: number) {
  m.box([0, 0.04, 0], [w - 0.06, 0.08, d - 0.06], L.CONCRETE);
  for (const s of [-1, 1]) { m.box([0, 0.06, s * (d / 2 - 0.05)], [w - 0.04, 0.12, 0.08], L.STEEL); m.box([s * (w / 2 - 0.05), 0.06, 0], [0.08, 0.12, d - 0.04], L.STEEL); }
}
const lamp = (m: MG, c: V3) => m.lamp(c);
const MODELS: Record<string, (m: MG) => void> = {
  sawbench: (m) => {
    pad(m, 2, 2);
    for (const x of [-0.7, 0.7]) for (const z of [-0.55, 0.55]) m.box([x, 0.4, z], [0.12, 0.7, 0.12], L.WOOD);
    m.box([0, 0.8, 0], [1.7, 0.1, 1.3], L.WOOD);
    m.box([0, 0.86, 0], [1.72, 0.02, 0.08], L.STEEL);
    m.cyl([0.1, 1.05, 0], 0.32, 0.03, L.STEEL, { axis: 'z', n: 14 });
    m.box([0.1, 1.15, 0], [0.5, 0.18, 0.12], L.HAZARD);
    m.box([-0.5, 0.62, 0.0], [0.42, 0.32, 0.4], L.OLIVE);
    m.cyl([-0.5, 0.62, 0.24], 0.1, 0.06, L.GUN, { axis: 'z', n: 8 });
    for (let i = 0; i < 3; i++) m.cyl([-0.35 + i * 0.25, 0.2, -0.75], 0.1, 1.2, L.WOOD, { axis: 'x', n: 7 });
    for (let i = 0; i < 4; i++) m.box([0.55, 0.92 + i * 0.05, 0.42], [0.6, 0.04, 0.18], L.CREAM);
    lamp(m, [0.75, 1.0, -0.55]);
  },
  kiln: (m) => {
    pad(m, 2, 2);
    m.cyl([0, 0.55, 0], 0.85, 1.0, L.BRICK, { n: 10, r1: 0.7 });
    m.cyl([0, 1.25, 0], 0.7, 0.4, L.BRICK, { n: 10, r1: 0.35 });
    m.cyl([0.35, 1.9, -0.3], 0.13, 1.1, L.BRICK, { n: 6, r1: 0.11 });
    m.cyl([0.35, 2.48, -0.3], 0.16, 0.06, L.RUST, { n: 6 });
    m.box([0, 0.38, 0.8], [0.5, 0.5, 0.12], L.GUN);
    m.box([0, 0.38, 0.87], [0.36, 0.34, 0.02], L.GLASS, { glow: 1 });
    for (const y of [0.3, 0.8]) m.cyl([0, y, 0], 0.87, 0.05, L.RUST, { n: 10, open: true });
    for (let i = 0; i < 4; i++) m.box([-0.75, 0.15 + i * 0.12, 0.6 - (i % 2) * 0.1], [0.4, 0.1, 0.12], L.WOOD, { ry: 0.3 });
    lamp(m, [0.7, 0.9, 0.6]);
  },
  crusher: (m) => {
    pad(m, 2, 2);
    m.box([0, 0.55, 0], [1.4, 0.9, 1.2], L.OLIVE);
    m.box([0, 1.02, 0], [1.44, 0.05, 1.24], L.HAZARD);
    m.hopper([0, 1.45, -0.05], 0.7, 1.3, 0.8, L.STEEL);
    m.cyl([0.86, 0.75, 0], 0.5, 0.12, L.GUN, { axis: 'x', n: 12 });
    m.cyl([0.92, 0.75, 0], 0.12, 0.08, L.STEEL, { axis: 'x', n: 6 });
    m.box([0, 0.3, 0.75], [0.6, 0.25, 0.4], L.STEEL, { rx: -0.35 });
    m.box([-0.45, 0.6, 0.62], [0.3, 0.2, 0.02], L.CREAM);
    lamp(m, [-0.6, 1.15, 0.5]);
  },
  feedvat: (m) => {
    pad(m, 2, 2);
    m.cyl([0, 0.75, 0], 0.72, 1.3, L.STEEL, { n: 12 });
    for (const y of [0.3, 0.75, 1.2]) m.cyl([0, y, 0], 0.74, 0.05, L.GUN, { n: 12, open: true });
    m.cyl([0, 1.45, 0], 0.6, 0.12, L.GUN, { n: 12 });
    m.box([0, 1.7, 0], [0.3, 0.3, 0.3], L.OLIVE);
    m.cyl([0, 1.92, 0], 0.06, 0.2, L.STEEL, { n: 6 });
    m.box([0, 0.9, 0.72], [0.22, 0.6, 0.04], L.GLASS, { glow: 1 });
    m.cyl([-0.7, 0.4, 0.55], 0.08, 0.5, L.COPPER, { n: 6 });
    lamp(m, [0.6, 1.5, 0.5]);
  },
  // MODELS v8: the small props rebuilt with real parts (they were 60-380 triangles of plain boxes)
  floodlight: (m) => {
    // a lattice mast on a bolted footing: a junction box, conduit, the lamp bar with two caged lamps and a ladder
    m.bbox([0, 0.09, 0], [0.72, 0.18, 0.72], L.CONCRETE, { b: 0.03 });
    m.bbox([0, 0.21, 0], [0.34, 0.06, 0.34], L.STEEL, { b: 0.01 });
    for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]] as const) m.bolt([x, 0.245, z], [0, 1, 0], 0.02);
    m.cyl([0, 1.62, 0], 0.075, 2.8, L.GUN, { n: 8 });
    for (const y of [0.6, 1.4, 2.2]) m.cyl([0, y, 0], 0.09, 0.05, L.STEEL, { n: 8 });
    m.bbox([0.0, 0.9, 0.14], [0.22, 0.3, 0.12], L.OLIVE, { b: 0.015 }); m.led([0.06, 1.0, 0.205], true, 0.025); m.box([-0.04, 0.84, 0.203], [0.08, 0.05, 0.01], L.CREAM);
    m.rod([0.0, 0.75, 0.14], [0.0, 0.25, 0.14], 0.018, L.INK); m.rod([0.05, 1.05, 0.11], [0.05, 3.05, 0.06], 0.014, L.INK);
    m.ibeam([0, 3.1, 0], 0.76, 'x', 0.08);
    for (const x of [-0.26, 0.26]) {
      m.rod([x, 3.1, 0.0], [x, 3.2, 0.06], 0.02, L.STEEL);
      m.bbox([x, 3.26, 0.06], [0.28, 0.22, 0.2], L.OLIVE, { rx: 0.4, b: 0.02 });
      m.box([x, 3.25, 0.17], [0.22, 0.16, 0.02], L.LAMP, { glow: 1, rx: 0.4 });
      for (const dx of [-0.07, 0, 0.07]) m.box([x + dx, 3.25, 0.185], [0.012, 0.18, 0.012], L.STEEL, { rx: 0.4 });
      m.vent([x, 3.38, -0.02], 0.18, 0.06, 0);
    }
    m.ladder(0, -0.12, 0.25, 2.9);
  },
  flagpole: (m) => {
    // a tapered pole on a stepped plinth with its plaque, the halyard and cleat, the truck and a flag in folds
    m.bbox([0, 0.08, 0], [0.62, 0.16, 0.62], L.CONCRETE, { b: 0.03 }); m.bbox([0, 0.2, 0], [0.4, 0.08, 0.4], L.CONCRETE, { b: 0.02 });
    m.box([0, 0.12, 0.312], [0.3, 0.1, 0.01], L.BRASS);
    m.cyl([0, 1.95, 0], 0.045, 3.5, L.STEEL, { n: 10, r1: 0.03 });
    m.cyl([0, 0.3, 0], 0.07, 0.12, L.STEEL, { n: 10 });
    m.cyl([0, 3.73, 0], 0.06, 0.06, L.BRASS, { n: 10 }); m.cyl([0, 3.8, 0], 0.035, 0.08, L.BRASS, { n: 8, r1: 0.005 });
    m.box([0.045, 0.9, 0], [0.04, 0.1, 0.03], L.STEEL);
    m.rod([0.05, 0.9, 0.0], [0.05, 3.7, 0.0], 0.005, L.INK, { n: 3 });
    // the flag: four panels in a gentle wave
    for (let i = 0; i < 4; i++) {
      const x = 0.1 + i * 0.2, z = Math.sin(i * 1.3) * 0.05, ry = Math.cos(i * 1.3) * 0.25;
      m.box([x, 3.35, z], [0.21, 0.5, 0.012], L.CREAM, { ry });
      m.box([x, 3.35, z + 0.008], [0.21, 0.12, 0.004], L.TEAL, { ry });
    }
  },
  fence: (m) => {
    // split-rail timber: posts with weathered tops sunk in a gravel footing, two rails let into them, a wire line,
    // nails and a tie
    for (const x of [-0.45, 0.45]) {
      m.cyl([x, 0.03, 0], 0.09, 0.06, L.CONCRETE, { n: 7, facet: true });
      m.box([x, 0.52, 0], [0.09, 1.0, 0.09], L.WOOD, { ry: x * 0.2 });
      m.cyl([x, 1.04, 0], 0.065, 0.06, L.WOOD, { n: 4, r1: 0.01, rot: Math.PI / 4, facet: true });
      for (const y of [0.35, 0.75]) m.bolt([x, y, 0.048], [0, 0, 1], 0.012);
    }
    for (const [y, r] of [[0.35, 0.02], [0.75, -0.015]] as const) m.box([0, y, 0.0], [1.02, 0.08, 0.045], L.WOOD, { rz: r });
    m.cable([-0.45, 0.58, 0.05], [0.45, 0.58, 0.05], 0.015, 0.006, L.STEEL, 5);
    m.rod([0.38, 0.72, 0.03], [0.4, 0.8, 0.03], 0.012, L.INK);
  },
  planterbox: (m) => {
    // MODELS v8: planked sides between corner posts with iron corner straps and nails, a rim cap, soil with stones
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { m.bbox([0, 0.09 + k * 0.155, s * 0.42], [0.8, 0.15, 0.05], L.WOOD, { b: 0.008 }); m.bbox([s * 0.42, 0.09 + k * 0.155, 0], [0.05, 0.15, 0.8], L.WOOD, { b: 0.008 }); }
    for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) { m.bbox([x, 0.25, z], [0.1, 0.5, 0.1], L.WOOD, { b: 0.01 }); m.box([x, 0.25, z], [0.112, 0.06, 0.112], L.RUST, { sharp: true }); m.box([x, 0.05, z], [0.112, 0.06, 0.112], L.RUST, { sharp: true }); }
    for (const s of [-1, 1]) { m.bbox([0, 0.5, s * 0.45], [0.98, 0.04, 0.08], L.WOOD, { b: 0.008 }); m.bbox([s * 0.45, 0.5, 0], [0.08, 0.04, 0.82], L.WOOD, { b: 0.008 }); }
    for (const x of [-0.3, 0.3]) for (const y of [0.09, 0.245, 0.4]) m.bolt([x, y, 0.448], [0, 0, 1], 0.009);
    m.box([0, 0.46, 0], [0.8, 0.04, 0.8], L.MOSS);
    for (const [x, z, r] of [[0.25, 0.22, 0.05], [-0.28, -0.2, 0.04], [0.3, -0.27, 0.035]] as const) m.cyl([x, 0.49, z], r, r * 0.8, L.CONCRETE, { n: 5, r1: r * 0.5, facet: true, rot: x * 9 });
    // MODELS v8: a leafy shrub (clustered leaf cones round a stem) instead of four green sticks
    m.cyl([0, 0.62, 0], 0.025, 0.25, L.WOOD, { n: 5, facet: true });
    for (const [x, y, z, r] of [[0, 0.86, 0, 0.2], [-0.16, 0.72, 0.08, 0.15], [0.15, 0.74, -0.06, 0.16], [0.04, 0.7, 0.2, 0.13], [-0.06, 0.73, -0.19, 0.14], [0.02, 1.0, 0.02, 0.12]] as const) {
      m.cyl([x, y, z], r, r * 1.1, L.MOSS, { n: 5, r1: r * 0.25, facet: true, rot: x * 7 });
      m.cyl([x, y - r * 0.5, z], r * 0.3, r * 0.5, L.MOSS, { n: 5, r1: r, facet: true, rot: z * 5 });
    }
  },
  signpost: (m) => {
    // a square post on a footing, two arrow boards on brackets with bolts, a hazard board and a cap
    m.bbox([0, 0.06, 0], [0.42, 0.12, 0.42], L.CONCRETE, { b: 0.02 });
    m.bbox([0, 1.02, 0], [0.08, 1.96, 0.08], L.GUN, { b: 0.01 });
    m.cyl([0, 2.02, 0], 0.06, 0.04, L.GUN, { n: 4, r1: 0.02, rot: Math.PI / 4 });
    for (const [y, dir, w, layer] of [[1.72, 1, 0.62, L.CREAM], [1.44, -1, 0.52, L.OLIVE]] as const) {
      const cx = dir * (w / 2 + 0.03);
      m.bbox([cx, y, 0], [w, 0.2, 0.035], layer, { b: 0.008 });
      m.poly([new THREE.Vector3(cx + dir * w / 2, y + 0.1, 0.018), new THREE.Vector3(cx + dir * (w / 2 + 0.12), y, 0.018), new THREE.Vector3(cx + dir * w / 2, y - 0.1, 0.018)], new THREE.Vector3(0, 0, 1), layer);
      m.box([cx - dir * 0.05, y, 0.019], [w * 0.6, 0.04, 0.004], L.INK);
      for (const s2 of [-1, 1]) m.bolt([dir * 0.08, y + s2 * 0.06, 0.02], [0, 0, 1], 0.012);
    }
    m.bbox([0, 1.15, 0.045], [0.3, 0.2, 0.02], L.HAZARD, { b: 0.006 });
  },
  bench: (m) => {
    // cast frames with arm rests, slatted seat and back on bolted rails, feet on pads
    for (const x of [-0.78, 0.78]) {
      m.bbox([x, 0.24, 0.02], [0.07, 0.44, 0.08], L.GUN, { b: 0.012 });
      m.bbox([x, 0.24, -0.16], [0.07, 0.44, 0.08], L.GUN, { b: 0.012, rx: 0.12 });
      m.bbox([x, 0.42, -0.04], [0.07, 0.05, 0.42], L.GUN, { b: 0.012 });
      m.bbox([x, 0.75, -0.21], [0.06, 0.62, 0.06], L.GUN, { b: 0.01, rx: -0.18 });
      m.bbox([x, 0.66, 0.02], [0.08, 0.04, 0.36], L.GUN, { b: 0.012 });
      m.box([x, 0.015, 0.0], [0.12, 0.03, 0.46], L.INK);
    }
    for (let i = 0; i < 4; i++) m.bbox([0, 0.47, 0.13 - i * 0.1], [1.74, 0.035, 0.085], L.WOOD, { b: 0.008 });
    for (let i = 0; i < 3; i++) m.bbox([0, 0.62 + i * 0.12, -0.21 - i * 0.022], [1.74, 0.085, 0.03], L.WOOD, { b: 0.008, rx: -0.18 });
    for (const x of [-0.6, 0, 0.6]) m.bolt([x, 0.49, 0.13], [0, 1, 0], 0.01);
  },
};


/** the machines the user's lowpix tool built (public/models/logistics/<kind>.glb from src/logistics/lowpix). V9 2.7:
 *  the premade buildings went: these four are machines now (they stand inside a room like any other indoor machine);
 *  the bunkhouse and the mess hall are room types (src/rooms/classify.ts), the crop plot is the Field zone below */
export const LOWPIX_KINDS = new Set(['kiln', 'sawbench', 'crusher', 'feedvat']);
/** in the world a lowpix building is its .glb, set down when placed; the instanced factory model is an empty footing */
const glbHooks = (kind: string) => ({
  model: (m: MG) => { m.box([0, -3, 0], [0.01, 0.01, 0.01], L.CONCRETE); },
  placed: (b: { x: number; y: number; z: number; r: number; dead: boolean }, f: { render: { group: THREE.Object3D } }) => {
    const put = () => {
      if (b.dead) return; const g = lowpixModel(kind); if (!g) return; const o = g.clone(true);
      o.position.set(b.x, b.y, b.z); o.rotation.y = -b.r * Math.PI / 2; f.render.group.add(o); (b as unknown as { __lp?: THREE.Object3D }).__lp = o;
      // MODELS v8: the tool's per-part extras dropped and the still parts folded into one mesh per material (a placed
      // building drew its 10-34 parts one by one in every pass)
      o.traverse((n) => { delete n.userData.part; delete n.userData.mirrored; delete n.userData.name; });
      mergeStatic(o, { name: 'lp:' + kind });
    };
    if (lowpixModel(kind, put)) put();
  },
  removed: (b: unknown) => { const o = (b as { __lp?: THREE.Object3D }).__lp; o?.removeFromParent(); },
});
const B = (kind: string, name: string, bcat: BuildCat, w: number, d: number, h: number, cost: FDef['cost'], power: number, desc: string, x: Partial<FDef> = {}) =>
  registerBuilding({ kind, name, bcat, cat: 'special', w, d, h, cost, power, hp: 400, desc, hooks: LOWPIX_KINDS.has(kind) ? glbHooks(kind) : { model: MODELS[kind] }, ...(LOWPIX_KINDS.has(kind) ? { shape: MODELS[kind] } : {}), ...x } as Partial<FDef> & Pick<FDef, 'kind' | 'name' | 'w' | 'd'>);
/** a machine another system already defines (production's factory/defs.ts) keeps its definition; only its tab and,
 *  when it has no model of its own yet, the lowpix model are added */
const M = (kind: string, name: string, bcat: BuildCat, w: number, d: number, h: number, cost: FDef['cost'], power: number, desc: string, x: Partial<FDef> = {}) => {
  const had = FDEFS[kind] as (FDef & { __colony?: boolean }) | undefined;
  if (had && !had.__colony) { had.bcat ??= bcat; return had; }
  const def = B(kind, name, bcat, w, d, h, cost, power, desc, x) as FDef & { __colony?: boolean };
  def.__colony = true;
  return def;
};

// ------------------------------------------------------------------ the ROOM tool, its openings and the Field zone
/** catalogue entries that are tools, not buildings (factory/build.ts reads FDef.tool): ROOM drags an outline,
 *  DOOR / WINDOW / WALL PORT snap to a room's wall metre, FIELD drags a zone of tilled tiles */
export type BuildTool = 'room' | 'door' | 'window' | 'port';
declare module '../factory/defs' {
  interface FDef {
    /** a catalogue entry that is a tool (rooms/openings), not a building */
    tool?: BuildTool;
  }
}
export const toolOf = (kind: FKind | null | undefined): BuildTool | null => (kind ? (FDEFS[kind] as FDef | undefined)?.tool ?? null : null);
/** the opening an opening tool lays */
export const OPENING_OF: Record<Exclude<BuildTool, 'room'>, 'door' | 'window' | 'port'> = { door: 'door', window: 'window', port: 'port' };
/** laid as RUNS of 1 m ghost tiles (factory/build.ts): each tile is a construction site job of RUN_TILE_S once its
 *  material is on site (V9 2.6: no instant builds) */
export const RUN_KINDS = new Set(['belt1', 'belt2', 'belt3', 'pipe', 'wall', 'found', 'fence', 'dam', 'field']);
export const RUN_TILE_S = 0.5;
const toolDef = (x: Partial<FDef>): Partial<FDef> => ({ input: 'none', output: 'none', solid: false, store: 0, buf: 0, ...x });

// art-bio: the stand-in shapes (ghosts, scaffolds, until the .glb arrives) of the lamp and the shelf
const LAMP_SHAPE = (m: MG) => {
  m.bbox([-0.18, 0.06, -0.18], [0.34, 0.12, 0.34], L.CONCRETE, { b: 0.02 });
  m.box([-0.18, 0.24, -0.18], [0.16, 0.24, 0.16], L.GUN);
  m.bbox([-0.18, 1.22, -0.18], [0.12, 2.2, 0.12], L.WOOD, { b: 0.01 });
  m.cyl([-0.18, 2.35, -0.18], 0.09, 0.05, L.WOOD, { n: 4, r1: 0.04, rot: Math.PI / 4 });
  m.bbox([0.12, 2.16, -0.18], [0.72, 0.1, 0.08], L.WOOD, { b: 0.01 });
  m.rod([-0.12, 1.66, -0.2], [0.3, 2.11, -0.2], 0.02, L.GUN);
  m.rod([0.4, 2.1, -0.18], [0.4, 1.9, -0.18], 0.006, L.INK);
  m.cyl([0.4, 1.62, -0.18], 0.1, 0.07, L.STEEL, { n: 8 });
  m.cyl([0.4, 1.76, -0.18], 0.075, 0.16, L.GLASS, { n: 8, glow: 1 });
  m.cyl([0.4, 1.86, -0.18], 0.09, 0.05, L.STEEL, { n: 8, r1: 0.03 });
};
const POT_SHAPE = (m: MG) => {
  m.cyl([0, 0.18, 0], 0.3, 0.04, L.WOOD, { n: 10 });
  m.cyl([0, 0.42, 0], 0.17, 0.42, L.RUST, { n: 12, r1: 0.25 });
};
const SHELF_SHAPE = (m: MG) => {
  for (const x of [-0.9, 0.9]) for (const z of [-0.38, 0.18]) m.box([x, 0.95, z], [0.05, 1.9, 0.05], L.GUN);
  for (const y of [0.17, 0.83, 1.49]) m.bbox([0, y, -0.1], [1.86, 0.03, 0.6], L.WOOD, { b: 0.008 });
  for (const [x, r] of [[-0.6, 0.2], [-0.2, 0.19]] as const) m.cyl([x, 0.45, -0.1], r, 0.52, L.CREAM, { n: 9, r1: r * 0.6 });
  m.bbox([0.42, 0.37, -0.1], [0.62, 0.36, 0.46], L.WOOD, { b: 0.01 });
  for (let i = 0; i < 4; i++) m.cyl([-0.78 + i * 0.15, 0.95, -0.05], 0.06, 0.18, L.GLASS, { n: 8 });
  for (let i = 0; i < 5; i++) m.cyl([0.3 + i * 0.1, 0.96, -0.02], 0.04, 0.22, L.TEAL, { n: 6, r1: 0.02 });
  for (let i = 0; i < 8; i++) m.box([-0.28 + i * 0.06, 1.63, -0.1], [0.05, 0.24 + (i % 3) * 0.03, 0.2], i % 2 ? L.RED : L.OLIVE);
};
/** a planter's plant: a local small species (no trees) grown on its soil (y above the floor, about h metres tall) */
const plantHooks = (y: number, h: number) => ({
  placed: (b: { id: number; x: number; y: number; z: number; r: number; dead: boolean }, f: { render: { group: THREE.Object3D } }) => {
    try {
      const small = floraSpeciesFor().filter((s) => !s.tree);
      if (!small.length || b.dead) return;
      const o = buildPlantObject(small[b.id % small.length], b.id * 7 + 3, 'light', { shadows: true });
      const ph = (o.userData.plant as { height?: number } | undefined)?.height ?? 1;
      o.scale.setScalar(Math.min(1.4, h / Math.max(0.05, ph)));
      o.position.set(b.x, b.y + y, b.z); o.rotation.y = b.id * 1.9;
      f.render.group.add(o); (b as unknown as { __plant?: THREE.Object3D }).__plant = o;
    } catch (e) { console.warn('planter plant', e); }
  },
  removed: (b: unknown) => { const o = (b as { __plant?: THREE.Object3D }).__plant; o?.removeFromParent(); },
});
const planterHooks = plantHooks(0.48, 0.95);

let done = false;
/** add the colony buildings (once, before the catalogue is shown) */
export function registerColonyBuildings() {
  if (done) return; done = true;
  M('sawbench', 'Sawbench', 'processing', 2, 2, 1.4, { ore: 8, carbon: 10 }, 2, 'A bench saw on a cast frame. Logs in, sawn planks out; the offcuts go to the kiln. Stands in a room.', { station: 'saw', operable: true, skill: 'works' });
  M('kiln', 'Kiln', 'processing', 2, 2, 2.5, { soil: 20, ore: 4 }, 0, 'A brick dome: clay to brick, soil and carbon to concrete, wood to charcoal. Stands in a room.', { station: 'kiln', operable: true, skill: 'works' });
  M('crusher', 'Jaw Crusher', 'processing', 2, 2, 2.0, { ore: 14, iron_plate: 4 }, 6, 'Two jaws and a flywheel break raw ore to gravel-sized crushed ore. Stands in a room.', { station: 'crusher', operable: true, skill: 'works' });
  M('feedvat', 'Feedstock Vat', 'bio', 2, 2, 2.0, { iron_plate: 6, glass: 2, ore: 6 }, 3, 'A stirred, heated tank that digests biomass into feedstock for the beasts. Stands in a room.', { station: 'vat', operable: true, skill: 'works' });
  // the ROOM tool and its openings (their bills are a 3 x 4 plank shed's and a plank wall's; the readout prices the
  // real outline in the chosen material)
  B('room', 'Room', 'habitat', 3, 4, 3, { plank: 20 }, 0, 'Drag an outline on the 1 m grid, then pick the shell material. The pod\'s drones fly the material to the site and raise it stage by stage. Walls, roof and a door make it a room.', toolDef({ tool: 'room', hooks: {} }));
  B('door', 'Door', 'habitat', 1, 1, 2.2, { plank: 2, iron_rod: 1 }, 0, 'A door in a wall metre of a room (2 units of the wall material and an iron rod). A room needs one.', toolDef({ tool: 'door', hooks: {} }));
  B('window', 'Window', 'habitat', 1, 1, 2.0, { plank: 1, glass: 1 }, 0, 'A glazed window in a wall metre (1 unit and 1 glass): light raises the room score.', toolDef({ tool: 'window', hooks: {} }));
  B('wall_port', 'Wall Port', 'habitat', 1, 1, 1.0, { plank: 1 }, 0, 'A collared hole low in a wall metre: belts and pipes pass through walls only here.', toolDef({ tool: 'port', hooks: {} }));
  // the Field zone (the crop plot's successor): drag a rectangle of tilled tiles
  B('field', 'Field', 'bio', 1, 1, 0.35, { soil: 1 }, 0, 'Drag a zone of tilled ground: grass comes up on it and is cut by the pod\'s drones. Fertilizer in the stores makes it grow half as fast again.', { input: 'none', output: 'none', solid: false, buf: 0, hooks: fieldHooks() });
  B('floodlight', 'Floodlight Mast', 'decor', 1, 1, 3.4, { ore: 4, copper_wire: 1 }, 1, 'Two lamps on a mast. Night shifts work faster in the light.', { input: 'none', output: 'none', solid: false, skill: 'works', work: 4 });
  B('flagpole', 'UNAA Flagpole', 'decor', 1, 1, 3.8, { ore: 3 }, 0, 'The program flag over the settlement.', { input: 'none', output: 'none', solid: false, skill: 'works', work: 3 });
  B('fence', 'Timber Fence', 'decor', 1, 1, 1.0, { carbon: 2 }, 0, 'Post-and-rail fencing. Drag to lay a run.', { input: 'none', output: 'none', skill: 'works', work: 1 });
  // art-bio: the planter box plants one of the region's own small plants (not a tree) on its soil, as the eco planter
  // sows local species; decor for the room score
  B('planterbox', 'Planter Box', 'decor', 1, 1, 0.9, { carbon: 3, soil: 4 }, 0, 'A box of the region\'s own hardy plants.', { input: 'none', output: 'none', solid: false, skill: 'works', work: 2, hooks: { model: MODELS.planterbox, ...planterHooks } });
  registerContent('planterbox', ['decor']);
  B('plant_pot', 'Plant Pot', 'decor', 1, 1, 1.0, { soil: 2, clay: 1 }, 0, 'A terracotta pot on a stand with one of the region\'s plants in it. Decor for a room.', { input: 'none', output: 'none', solid: false, skill: 'works', work: 1, hooks: { model: POT_SHAPE, ...plantHooks(0.55, 0.7) } });
  // art-bio: the room lamp and the shelf (src/models/props9.ts; drawn by their .glb, factory/glbMachines.ts): a Barn, a
  // Clinic and a Research Room need a lamp (rooms/classify.ts tags 'lamp'), a store or lab takes shelves ('shelf')
  B('lamp', 'Lamp', 'habitat', 1, 1, 2.4, { plank: 2, iron_rod: 1 }, 0, 'A hurricane lantern on a bracket post. It lights the room it stands in: a Barn, a Clinic and a Research Room need one.', { input: 'none', output: 'none', solid: false, skill: 'works', work: 2, hooks: { model: LAMP_SHAPE } });
  B('shelf', 'Shelf', 'storage', 2, 1, 1.9, { plank: 4, iron_rod: 2 }, 0, 'Slotted-angle racking with plank shelves, stocked with sacks, jars and rope. Furnishes a store, a lab or a barn.', { input: 'none', output: 'none', solid: false, skill: 'works', work: 3, hooks: { model: SHELF_SHAPE } });
  // art-bio: V9 2.7 has no premade buildings: the Worker Pen leaves the menu; beasts live in a drawn room the classifier
  // calls a Barn (trough, straw beds, a lamp, a window)
  if (FDEFS.barracks) FDEFS.barracks.hidden = true;
  B('signpost', 'Signpost', 'decor', 1, 1, 2.0, { ore: 1, carbon: 1 }, 0, 'A stencilled direction board.', { input: 'none', output: 'none', solid: false, skill: 'works', work: 1 });
  B('bench', 'Bench', 'decor', 2, 1, 0.9, { carbon: 4 }, 0, 'Somewhere for the crew to sit at shift change.', { input: 'none', output: 'none', solid: false, skill: 'works', work: 2 });
  // the colony posters (src/art/posters.ts): one Poster Board per title, paper and ink
  registerPosters();
}
