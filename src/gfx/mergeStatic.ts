// MERGE STATIC (POLISH v8): fold the still meshes of a model into one mesh per material (fewer draw calls, the same
// look). Meshes that move, blink, are picked one by one or carry their own data stay as they are.
//   mergeStatic(root, { keep }) -> number of draw calls saved
// keep(o): true for an object whose subtree must stay (animated parts, lamps, lights, mounts). Meshes with userData,
// skinned / instanced / morphed meshes, multi-material meshes and hidden ones are always kept. The merged meshes are
// added to `root` in its local frame; the originals are removed (their geometries are NOT disposed: loaded models
// share them through caches). Call it again after async parts arrive: what is already merged merges on.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const sig = (g: THREE.BufferGeometry) => Object.keys(g.attributes).sort().map((k) => k + (g.attributes[k] as THREE.BufferAttribute).itemSize + ((g.attributes[k] as THREE.BufferAttribute).normalized ? 'n' : '')).join(',') + (g.index ? '|i' : '|n');

export function mergeStatic(root: THREE.Object3D, o: { keep?: (obj: THREE.Object3D) => boolean; name?: string } = {}): number {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<string, THREE.Mesh[]>();
  const visit = (obj: THREE.Object3D) => {
    if (obj !== root && o.keep?.(obj)) return;
    if (!obj.visible) return;
    const m = obj as THREE.Mesh;
    if (m.isMesh && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material)
      && !m.geometry.morphAttributes?.position && !Object.keys(m.userData).length && m.geometry.attributes.position && !(m.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry
      && !m.customDepthMaterial && !m.customDistanceMaterial && m.onBeforeRender === THREE.Object3D.prototype.onBeforeRender /* no per-mesh hooks */
      && new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld).determinant() > 0 /* mirrored parts keep their own winding */) {
      const key = (m.material as THREE.Material).uuid + '|' + sig(m.geometry) + '|' + m.renderOrder;
      let l = groups.get(key); if (!l) groups.set(key, (l = [])); l.push(m);
    }
    for (const ch of obj.children.slice()) visit(ch);
  };
  visit(root);
  let saved = 0;
  const mw = new THREE.Matrix4();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos: THREE.BufferGeometry[] = [];
    for (const m of list) { const g = m.geometry.clone(); mw.multiplyMatrices(inv, m.matrixWorld); g.applyMatrix4(mw); for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k]; geos.push(g); }
    let merged: THREE.BufferGeometry | null = null;
    try { merged = mergeGeometries(geos, false); } catch { merged = null; }
    for (const g of geos) if (g !== merged) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere(); merged.computeBoundingBox();
    const first = list[0], mesh = new THREE.Mesh(merged, first.material);
    mesh.name = (o.name ?? 'merged') + ':' + ((first.material as THREE.Material).name || first.name || 'mat');
    mesh.castShadow = list.some((m) => m.castShadow); mesh.receiveShadow = list.some((m) => m.receiveShadow);
    mesh.renderOrder = first.renderOrder; mesh.frustumCulled = list.every((m) => m.frustumCulled);
    mesh.layers.mask = first.layers.mask;
    for (const m of list) m.removeFromParent();
    root.add(mesh);
    saved += list.length - 1;
  }
  return saved;
}
