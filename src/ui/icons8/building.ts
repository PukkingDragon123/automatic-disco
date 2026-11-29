// ICONS v8 · BUILDING PICTURES. The build catalogue's card art and the data card's turntable, photographed from the
// real 3D building (build/vignette.ts liveModel: the lowpix .glb, a container with its load, or the factory's model)
// by the icon studio: its lighting rig, AO, rim, thin ink and drop shadow, at the device's resolution. Plain materials
// are swapped for physically based stand-ins; materials with their own shader hooks (the factory's layered machine
// material) are kept as they are and lit by the same rig.
//   buildingStill(kind, w, h, ang, res?) -> canvas (w x h CSS px at res device px each) | null
//   PIC_RES                                  the device pixels per CSS pixel the pictures are made at
import * as THREE from 'three';
import { FDEFS, type FKind } from '../../factory/defs';
import { liveModel } from '../build/vignette';
import { bake, pbrMat } from './studio';

export const PIC_RES = Math.max(1, Math.min(2, typeof devicePixelRatio === 'number' ? Math.round(devicePixelRatio) : 1));
const models = new Map<string, THREE.Group>();
function model(kind: FKind): THREE.Group | null {
  let g = models.get(kind); if (g) return g;
  if (!FDEFS[kind]) return null;
  const lv = liveModel(kind, () => { models.delete(kind); });
  g = new THREE.Group(); g.add(lv.root);
  g.traverse((n) => {
    const m = n as THREE.Mesh; if (!m.isMesh) return;
    const sw = (x: THREE.Material) => (x.onBeforeCompile && x.onBeforeCompile.toString().length > 40 ? x : pbrMat(x));
    m.material = Array.isArray(m.material) ? m.material.map(sw) : sw(m.material);
  });
  models.set(kind, g);
  return g;
}
/** a building's picture turned by `ang` (rad): w x h CSS px at `res` device px each */
export function buildingStill(kind: FKind, w: number, h: number, ang = 0, res = PIC_RES): HTMLCanvasElement | null {
  const g = model(kind); if (!g) return null;
  return bake(g, Math.round(w * res), Math.round(h * res), { yaw: ang - 0.67, pitch: 0.5, fill: 0.88, fov: 24, outline: Math.max(1, res * 0.9), shadow: 0.5 });
}
