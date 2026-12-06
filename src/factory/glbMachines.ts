// MODELS v9: factory machines drawn from Blender-built .glb models (tools/blender/models/*.py, src/game/V7.md
// "MODELS v9") instead of the procedural MODELS geometry. A building whose render batch key is listed here is drawn
// by a GlbMachineBatch once its .glb has arrived (until then, and if it fails to load, the procedural model stands
// in). Moving parts keep the procedural model's motion (Part mode / axis / speed / amp in src/factory/models.ts):
// the .glb's node 'part<k>' is posed like MODELS' parts[k], about the node's own origin. The node 'lamp' is the
// status lens, tinted per instance with the status colour.
import * as THREE from 'three';
import type { FBuilding } from './factory';
import { GlbInstances, type GlbAsset } from '../models/glb';
import type { GFlag } from '../gfx/gbuf';

/** render batch key (FactoryRender.batchKey) -> v9 model name */
export const GLB_MACHINES: Record<string, string> = {
  'm:smelter': 'smelter',
  'm:assembler': 'assembler',
  'm:minerminer1': 'miner1',
};

/** the index into MODELS' parts for a .glb node name ('part0' -> 0), or -1 */
export const partIndex = (node: string) => (node.startsWith('part') ? Number(node.slice(4)) : -1);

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
