// TOOL GALLERY (V9 4.1, src/tools/models/diy.html): the scrap-built tools as the UI shows them. Row 1: each pod tool
// model (dressed with its tools/blender tool_diy .glb) photographed by the icon studio (flat light, nearest texels,
// black ink, palette snap); row 2: the beasts' cy_ tool arm heads; row 3: the 32 x 32 pixel sprites at 4x.
import * as THREE from 'three';
import { buildToolModel, TOOL_MODEL_IDS } from './index';
import { bake, pbrify } from '../../ui/icons8/studio';
import { cloneGlb, loadGlb } from '../../models/glb';
import { pxCanvas } from '../../ui/icons8/px';

const CY = ['cy_drill', 'cy_saw', 'cy_welder', 'cy_gripper', 'cy_digclaw'];
const DIY = ['drill', 'grab', 'cannon', 'carry', 'lift', 'scanner', 'sampler', 'seeder', 'weld'];
function cell(title: string, c: HTMLCanvasElement | null) {
  const d = document.createElement('div'); d.style.cssText = 'display:inline-flex;flex-direction:column;align-items:center;margin:6px;font:12px monospace;color:#cfc6a8';
  if (c) { c.style.imageRendering = 'pixelated'; d.append(c); }
  const t = document.createElement('div'); t.textContent = title; d.append(t);
  return d;
}
async function main() {
  document.body.style.cssText = 'margin:0;background:#2a302c';
  await Promise.all([...DIY.map((i) => loadGlb('tool_' + i)), ...CY.map((i) => loadGlb(i))]);
  const rows = [document.createElement('div'), document.createElement('div'), document.createElement('div')];
  for (const r of rows) document.body.append(r);
  for (const id of DIY) {
    const m = buildToolModel(id, { lod: 'hero', level: 2, animated: false }); if (!m) continue;
    const g = new THREE.Group(); g.add(pbrify(m));
    rows[0].append(cell(id, bake(g, 240, 180, { yaw: 0.55, pitch: 0.38, fill: 0.86 })));
  }
  for (const id of CY) {
    const g0 = cloneGlb(id); const t = g0?.getObjectByName(id === 'cy_digclaw' ? 'claws' : 'tool'); if (!t) continue;
    const w = new THREE.Group(); t.updateWorldMatrix(true, true); const c = t.clone(); c.applyMatrix4(t.parent!.matrixWorld); w.add(c);
    rows[1].append(cell(id, bake(pbrify(w), 200, 180, { yaw: 0.9, pitch: 0.42, fill: 0.84 })));
  }
  for (const k of [...TOOL_MODEL_IDS.map((i) => 'tool:' + i), ...CY.map((i) => 'item:' + i)]) rows[2].append(cell(k.split(':')[1], pxCanvas(k, 128)));
  document.title = 'diy done';
}
void main();
