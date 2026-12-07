// MODELS v9: factory machines drawn from Blender-built .glb models (tools/blender/models/*.py, src/game/V7.md
// "MODELS v9") instead of the procedural MODELS geometry. A building whose KIND is listed in GLB_MACHINES is drawn by
// a GlbMachineBatch once its .glb has arrived (until then, and if it fails to load, the procedural model stands in).
// Kinds that share a procedural model (campfire_forge and boiler, field_bench and constructor, implant_fab and
// manufacturer...) each get their own .glb. Moving parts: node 'part<k>' moves by GLB_MOTION[model][k] (mode / axis /
// speed / amp, as src/factory/models.ts Part), about the node's own origin, while the machine works (b.phase); a
// model with no GLB_MOTION entry moves like the procedural model's parts[k]. The node 'lamp' is the status lens,
// tinted per instance with the status colour. The anchor 'work' is where a beast stands to work the machine.
//
//   GLB_MACHINES[kind]   -> model name          GLB_MOTION[model] -> the part motions
//   workSpot(b, r)       -> { x, z, yaw } | null  where a worker of radius r stands to work b (world), facing it
//   glbAnchor(b, name)   -> { x, y, z } | null    any anchor of b's model in world space ('in0', 'out', 'smoke', ...)
import * as THREE from 'three';
import type { FBuilding } from './factory';
import type { Part } from './models';
import { GlbInstances, glbInfo, type GlbAsset } from '../models/glb';
import { PROPS9, PROP_BUILDINGS } from '../models/props9';
import type { GFlag } from '../gfx/gbuf';
import { POSTER_KINDS, POSTER_MODEL } from '../art/posters';

/** building kind -> v9 model name */
export const GLB_MACHINES: Record<string, string> = {
  smelter: 'smelter',
  assembler: 'assembler',
  miner1: 'miner1',
  burner_drill: 'burner_drill',
  constructor: 'constructor_press',
  foundry: 'foundry',
  refinery: 'refinery',
  manufacturer: 'manufacturer',
  implant_fab: 'implant_fab',
  campfire_forge: 'campfire_forge',
  field_bench: 'field_bench',
  sawbench: 'sawbench',
  kiln: 'kiln',
  composter: 'composter',
  feed_mixer: 'feed_mixer',
  loom: 'loom',
  // art-bio: the bio machines, beast furniture and room props (src/models/props9.ts): sampler, sequencer, splice_rig,
  // implant_table, nest, research_desk, trough, straw_bed, cage_trap, shearing_post, lamp, shelf, planterbox, crate
  ...Object.fromEntries(PROP_BUILDINGS.map((k) => [k, PROPS9[k]])),
  // the colony posters (src/art/posters.ts): every title stands on the one Poster Board
  ...Object.fromEntries(POSTER_KINDS.map((k) => [k, POSTER_MODEL])),
};

export type GlbMotion = Pick<Part, 'mode' | 'axis' | 'speed' | 'amp'>;
/** a .glb's own part motions, by model name (index k drives node 'part<k>'); speeds are per unit of work phase */
export const GLB_MOTION: Record<string, GlbMotion[]> = {
  burner_drill: [{ mode: 'spin', axis: 'y', speed: 5 }, { mode: 'spin', axis: 'x', speed: 9 }],
  burner: [{ mode: 'spin', axis: 'x', speed: 9 }],
  constructor_press: [{ mode: 'press', axis: 'y', speed: 0.9, amp: 0.16 }, { mode: 'spin', axis: 'x', speed: 5 }],
  field_bench: [{ mode: 'spin', axis: 'x', speed: 7 }, { mode: 'rock', axis: 'x', speed: 2.2, amp: 0.18 }],
  campfire_forge: [{ mode: 'rock', axis: 'x', speed: 1.4, amp: 0.2 }],
  foundry: [{ mode: 'rock', axis: 'x', speed: 0.35, amp: 0.35 }, { mode: 'spin', axis: 'x', speed: 10 }, { mode: 'press', axis: 'x', speed: 0.4, amp: 0.35 }],
  kiln: [{ mode: 'spin', axis: 'x', speed: 6 }],
  sawbench: [{ mode: 'spin', axis: 'x', speed: 18 }, { mode: 'press', axis: 'z', speed: 0.5, amp: 0.28 }, { mode: 'spin', axis: 'x', speed: 8 }],
  refinery: [{ mode: 'spin', axis: 'z', speed: 8 }, { mode: 'spin', axis: 'y', speed: 2.5 }],
  manufacturer: [{ mode: 'press', axis: 'x', speed: 0.3, amp: 0.9 }, { mode: 'yaw', axis: 'y', speed: 1.1, amp: 0.9 }, { mode: 'press', axis: 'y', speed: 0.7, amp: 0.12 }],
  implant_fab: [{ mode: 'spin', axis: 'x', speed: 14 }, { mode: 'spin', axis: 'y', speed: 6 }, { mode: 'yaw', axis: 'y', speed: 0.8, amp: 0.7 }, { mode: 'spin', axis: 'y', speed: 5.5 }, { mode: 'spin', axis: 'y', speed: 6.5 }],
  composter: [{ mode: 'spin', axis: 'x', speed: 1.5 }],
  feed_mixer: [{ mode: 'spin', axis: 'x', speed: 3 }, { mode: 'press', axis: 'z', speed: 0.6, amp: 0.2 }],
  loom: [{ mode: 'bob', axis: 'y', speed: 0.5, amp: 0.08 }, { mode: 'rock', axis: 'x', speed: 1.0, amp: 0.22 }, { mode: 'spin', axis: 'z', speed: 4 }],
  // art-bio: the Sequencer's vial carousel turns and its tape spools run; the Splice Rig's injector carriage travels
  // its gantry over the vial drum, which indexes round
  bio_sequencer: [{ mode: 'spin', axis: 'y', speed: 1.2 }, { mode: 'spin', axis: 'z', speed: 3 }, { mode: 'spin', axis: 'z', speed: 3 }],
  bio_splice_rig: [{ mode: 'press', axis: 'x', speed: 0.25, amp: 0.45 }, { mode: 'spin', axis: 'y', speed: 0.6 }],
};

/** per building kind: a pose for any other named node (relative to its pivot, as a part's), or null to leave it at
 *  rest. Registered by the kind's owner, e.g. the Cage Trap's drop door (beasts/furniture.ts) */
export const GLB_NODE_POSE: Record<string, (b: FBuilding, node: string) => THREE.Matrix4 | null> = Object.create(null);

/** the index into the part motions for a .glb node name ('part0' -> 0), or -1 */
export const partIndex = (node: string) => (node.startsWith('part') ? Number(node.slice(4)) : -1);

/** a model-space point of building b's model to world space (the building's rotation and position) */
function toWorld(b: FBuilding, x: number, y: number, z: number) {
  const a = -(b.r & 3) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  return { x: b.x + x * c + z * s, y: b.y + y, z: b.z - x * s + z * c };
}
/** any anchor of b's .glb model in world space ('work', 'in0', 'out', 'smoke'...), or null */
export function glbAnchor(b: FBuilding, name: string): { x: number; y: number; z: number } | null {
  const model = GLB_MACHINES[b.kind], n = model ? glbInfo(model)?.nodes?.[name] : undefined;
  return n ? toWorld(b, n.at[0], n.at[1], n.at[2]) : null;
}
/** where a worker of radius r stands to work machine b (its model's 'work' anchor, pushed out by r from the nearest
 *  footprint edge), facing the anchor's side of the machine; null if the model has no work station */
export function workSpot(b: FBuilding, r = 0): { x: number; z: number; yaw: number } | null {
  const model = GLB_MACHINES[b.kind], info = model ? glbInfo(model) : undefined, n = info?.nodes?.work;
  if (!n) return null;
  const [lx, , lz] = n.at, hw = b.def.w / 2, hd = b.def.d / 2;
  // outward: off the footprint edge the anchor stands beyond
  const ox = Math.abs(lx) - hw > Math.abs(lz) - hd ? Math.sign(lx) : 0, oz = ox ? 0 : Math.sign(lz) || 1;
  const p = toWorld(b, lx + ox * r * 0.6, 0, lz + oz * r * 0.6), q = toWorld(b, lx - ox, 0, lz - oz);
  return { x: p.x, z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z) };
}

export class GlbMachineBatch {
  readonly list: FBuilding[] = [];
  readonly inst: GlbInstances;
  constructor(readonly asset: GlbAsset, parent: THREE.Object3D) {
    this.inst = new GlbInstances(asset, parent, 16, { tinted: ['lamp'] });
  }
  dispose() { this.inst.dispose(); }
}

/** one copy drawn on its own with a G-buffer flag (the selection / hover rim) */
export class GlbSingle {
  readonly flag: GFlag = { value: 1 };
  readonly inst: GlbInstances;
  constructor(readonly asset: GlbAsset, parent: THREE.Object3D) {
    this.inst = new GlbInstances(asset, parent, 1, { flag: this.flag, tinted: ['lamp'] });
  }
}
