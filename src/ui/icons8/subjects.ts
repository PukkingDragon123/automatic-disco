// ICONS · THE SUBJECTS: every icon key and how to build its model in the browser (the item's resource form, a cyber
// part's .glb tool node, the pod tool kit, the studio HUD objects, the factory machines). Shared by the old underpaint
// capture (pxcap.ts) and the Cycles icon export (r3dexp.ts: each model as a .glb for tools/icons/blcap.py).
import * as THREE from 'three';
import { ITEM_IDS, itemIcon, setItemPicture } from '../../factory/items';
import { registerGeoItems } from '../../world/geo/items';
import { registerCyberLine } from '../../factory/v9';
import { itemModel } from './items';
import { iconModel } from './index';
import { buildToolModel, TOOL_MODEL_IDS } from '../../tools/models';
import { FDEFS } from '../../factory/defs';
import { liveModel } from '../build/vignette';
import { FORMS } from '../../world/resources3d/forms';
import { cloneGlb, glbInfo } from '../../models/glb';

export type IconSub = { glb?: string; key: string; kind: 'model' | 'image'; build?: () => THREE.Object3D | null; url?: string; pose?: { yaw: number; pitch: number } };
export const HUD = ['pick', 'wrench', 'flask', 'meal', 'crate', 'medkit', 'gear', 'bolt', 'coins', 'gift', 'helix', 'scroll', 'core', 'drone', 'lock', 'compass', 'dish', 'film', 'badge', 'stores'];

/** every icon subject: items (resource forms, cyber-part models, else a picture), pod tools, HUD objects, machines */
export function iconSubjects(only?: string[]): IconSub[] {
  try { registerGeoItems(); } catch { /* already */ }
  try { registerCyberLine(); } catch { /* already */ }
  const out: IconSub[] = [];
  setItemPicture(null);
  for (const id of ITEM_IDS) {
    if (FORMS[id]) out.push({ key: 'item:' + id, kind: 'model', build: () => itemModel(id) });
    else if (glbInfo(id)) out.push({ key: 'item:' + id, kind: 'model', glb: id, build: () => { const g = cloneGlb(id); const t = g?.getObjectByName('tool'); if (g && t) { const w = new THREE.Group(); t.updateWorldMatrix(true, true); const c = t.clone(); c.applyMatrix4(t.parent!.matrixWorld); w.add(c); return w; } return g; }, pose: { yaw: 0.9, pitch: 0.45 } });
    else out.push({ key: 'item:' + id, kind: 'image', url: itemIcon(id, 64) });
  }
  for (const id of TOOL_MODEL_IDS) out.push({ key: 'tool:' + id, kind: 'model', build: () => buildToolModel(id, { lod: 'icon', level: 2 }) as THREE.Object3D | null, pose: { yaw: 0.5, pitch: 0.35 } });
  for (const n of HUD) out.push({ key: 'hud:' + n, kind: 'model', build: () => iconModel(n) });
  for (const k of Object.keys(FDEFS)) out.push({ key: 'machine:' + k, kind: 'model', build: () => liveModel(k as never).root, pose: { yaw: -0.67, pitch: 0.5 } });
  return only ? out.filter((s) => only.some((o) => s.key.startsWith(o))) : out;
}
