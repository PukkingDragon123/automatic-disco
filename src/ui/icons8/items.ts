// ICONS v8 · ITEM PICTURES. Every real item (src/world/resources3d: FORMS, the resources agent's low-poly models with
// variants, heaps and piles) photographed by the icon studio: the item's own icon composition (iconMesher: a unit, a
// heap or a small pile), its painted library-method tiles at close-up density on physically based materials (metal,
// gloss and glass codes get metalness / clearcoat, glowing codes emit), flat facets kept, then the studio's rig, AO,
// rim, thin ink and shadow.
//   itemModel(id) -> Object3D | null       ITEM_IDS (every item with a form)
import * as THREE from 'three';
import { formOf, FORMS } from '../../world/resources3d/forms';
import { iconMesher } from '../../world/resources3d/piles';
import { colorTex, emitTex, hasMat } from '../../world/resources3d/paint';
import { keyCode } from '../../world/resources3d/mats';
import { colorOf, cFlags, F_EMIT, F_GLOSS, F_METAL, F_GLASS } from '../../world/resources3d/codes';

const mats = new Map<string, THREE.Material>();
function itemMat(k: string): THREE.Material {
  let m = mats.get(k); if (m) return m;
  const c = keyCode(k), fl = cFlags(c), metal = !!(fl & F_METAL), glass = !!(fl & F_GLASS), gloss = !!(fl & F_GLOSS);
  let map: THREE.Texture | null = null, emap: THREE.Texture | null = null;
  if (hasMat(k)) { const t = colorTex(k, 160); map = t.clone(); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true; const e = emitTex(k, 160); if (e) { emap = e.clone(); emap.needsUpdate = true; } }
  m = new THREE.MeshPhysicalMaterial({
    map, color: map ? 0xffffff : colorOf(c), flatShading: true,
    metalness: metal ? 0.85 : 0, roughness: metal ? 0.34 : glass ? 0.06 : gloss ? 0.32 : 0.82, envMapIntensity: metal ? 1.5 : 1,
    clearcoat: glass || gloss ? 0.7 : 0, clearcoatRoughness: 0.18, transparent: glass, opacity: glass ? 0.82 : 1,
    emissive: emap ? new THREE.Color(0xffffff) : fl & F_EMIT ? new THREE.Color(colorOf(c)) : new THREE.Color(0), emissiveMap: emap, emissiveIntensity: emap || fl & F_EMIT ? 1.6 : 0,
  });
  mats.set(k, m); return m;
}
/** an item's icon composition as a studio model (null when the item has no form) */
export function itemModel(id: string): THREE.Object3D | null {
  let f: ReturnType<typeof formOf>;
  try { f = formOf(id); } catch { return null; }
  if (!f) return null;
  const M = iconMesher(id, f.icon?.n ?? 1, f.icon?.seed ?? 2, f.icon?.as);
  const g = new THREE.Group();
  for (const p of M.build()) g.add(new THREE.Mesh(p.geo, itemMat(p.mat)));
  // painted tiles are already light: a lower exposure keeps their colour (rock grey, not white)
  g.userData.iconPose = { yaw: f.icon?.yaw ?? 0.62, pitch: f.icon?.pitch ?? 0.5, fill: 0.84, exposure: 0.8, env: 0.7, sat: 1.2 };
  return g;
}
export const ITEM_IDS = Object.keys(FORMS);
