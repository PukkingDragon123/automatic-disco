// RIGID SKIN (MODELS v8): an animated hierarchy of small parts (a pod arm, a suit, a robot) drawn as one skinned mesh
// per material instead of one mesh per part and material. Every source mesh becomes a bone of its own: it stays where
// it is in the hierarchy (code keeps moving, turning and scaling it as before) but no longer draws; its triangles,
// baked in the root's frame, follow its matrixWorld through the skeleton. Same look, a fraction of the draw calls
// (shadow pass included).
//   rigidSkin(root, { keep, name, radius }) -> number of draw calls saved
//   unskin(root)  back to the separate part meshes (before parts break off: a robot's wreckage)
// keep(o): true for a subtree that must stay as it is (parts shown and hidden by code, per-part materials that change,
// lamps). Skinned / instanced / multi-material meshes and hidden ones always stay. Library materials (src/gfx/mat)
// project their texture from the bind pose, so it does not slide over a moving part.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';


export function rigidSkin(root: THREE.Object3D, o: { keep?: (obj: THREE.Object3D) => boolean; name?: string; radius?: number } = {}): number {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<THREE.Material, THREE.Mesh[]>();
  const visit = (obj: THREE.Object3D) => {
    if (obj !== root && o.keep?.(obj)) return;
    if (!obj.visible) return;
    const m = obj as THREE.Mesh;
    if (m.isMesh && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material)
      && !m.geometry.morphAttributes?.position && m.geometry.attributes.position && !(m.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry
      && m.onBeforeRender === THREE.Object3D.prototype.onBeforeRender) {
      const mat = m.material as THREE.Material;
      let l = groups.get(mat); if (!l) groups.set(mat, (l = [])); l.push(m);
    }
    for (const ch of obj.children) visit(ch);
  };
  visit(root);
  let saved = 0;
  const mw = new THREE.Matrix4();
  for (const [mat, list] of groups) {
    if (list.length < 2) continue;
    const geos: THREE.BufferGeometry[] = [], bones: THREE.Object3D[] = [], boneInv: THREE.Matrix4[] = [];
    // the attributes every part has (position, normal, uv, and a kit's own, e.g. the robots' atlas region)
    const keepAttr = Object.keys(list[0].geometry.attributes).filter((k) => list.every((m) => !!m.geometry.attributes[k] && m.geometry.attributes[k].itemSize === list[0].geometry.attributes[k].itemSize));
    for (const k of ['position', 'normal', 'uv']) if (!keepAttr.includes(k)) keepAttr.push(k);
    list.forEach((m, bi) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!keepAttr.includes(k)) g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      mw.multiplyMatrices(inv, m.matrixWorld); g.applyMatrix4(mw);
      if (mw.determinant() < 0) { // a mirrored part: turn its triangles back round
        for (const k of Object.keys(g.attributes)) {
          const at = g.attributes[k] as THREE.BufferAttribute, n = at.itemSize, a = at.array as Float32Array;
          for (let v = 0; v + 2 < at.count; v += 3) for (let c = 0; c < n; c++) { const i1 = (v + 1) * n + c, i2 = (v + 2) * n + c, t = a[i1]; a[i1] = a[i2]; a[i2] = t; }
        }
      }
      const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      geos.push(g); bones.push(m); boneInv.push(m.matrixWorld.clone().invert());
    });
    let merged: THREE.BufferGeometry | null = null;
    try { merged = mergeGeometries(geos, false); } catch { merged = null; }
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingBox(); merged.computeBoundingSphere();
    const sk = new THREE.SkinnedMesh(merged, mat);
    sk.name = (o.name ?? 'rigid') + ':' + (mat.name || mat.type);
    sk.castShadow = list.some((m) => m.castShadow); sk.receiveShadow = list.some((m) => m.receiveShadow);
    sk.renderOrder = list[0].renderOrder; sk.layers.mask = list[0].layers.mask;
    // parts move: cull on a sphere that holds every pose (or never)
    if (o.radius) { sk.boundingSphere = new THREE.Sphere(new THREE.Vector3(), o.radius); sk.frustumCulled = true; } else sk.frustumCulled = false;
    sk.userData.rigidParts = list.map((m) => [m, m.castShadow]);
    root.add(sk);
    // bones are the parts themselves (any Object3D: the skeleton only reads matrixWorld)
    sk.bind(new THREE.Skeleton(bones as unknown as THREE.Bone[], boneInv), root.matrixWorld.clone());
    for (const m of list) { m.visible = false; m.castShadow = false; }
    saved += list.length - 1;
  }
  return saved;
}

/** undo rigidSkin under root: the part meshes draw again, the skinned meshes go */
export function unskin(root: THREE.Object3D) {
  const sks: THREE.SkinnedMesh[] = [];
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.userData.rigidParts) sks.push(o as THREE.SkinnedMesh); });
  for (const sk of sks) {
    for (const [m, cast] of sk.userData.rigidParts as [THREE.Mesh, boolean][]) { m.visible = true; m.castShadow = cast; }
    sk.removeFromParent(); sk.geometry.dispose(); sk.skeleton.dispose();
  }
}
