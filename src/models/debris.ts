// MODELS v8: the wreckage the pod shed on the way in, strewn along its skid: charred heat-shield tiles, crumpled hull
// panels with their orange band, a snapped landing strut with its piston, a torn cable loom, an RCS quad ripped off its
// mount, small fragments, and the earth the pod ploughed up heaped along both sides of the furrow. Every surface from
// the MATERIAL LIBRARY (32 px/m, the world look); folded into one mesh per material (a handful of draw calls).
import * as THREE from 'three';
import { matMaterial } from '../gfx/mat';
import { mergeStatic } from '../gfx/mergeStatic';
import { unitOf } from '../world/resources3d/piles';
import { meshesOf } from '../world/resources3d/mats';

const hash = (a: number, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const MATS = new Map<string, THREE.Material>();
const M = (name: string, color?: number, side?: THREE.Side) => { const k = name + (color ?? '') + (side ?? ''); let m = MATS.get(k); if (!m) MATS.set(k, (m = matMaterial(name, { color, side }))); return m; };

/** a thin plate crumpled by noise (w x d, t thick), bent about its length */
function crumpled(w: number, d: number, t: number, seed: number, bend: number) {
  const g = new THREE.BoxGeometry(w, t, d, 6, 1, 5), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const y = Math.sin(x / w * Math.PI * 1.3 + seed) * bend + (hash(Math.round(x * 9), Math.round(z * 9), seed) - 0.5) * 0.05 + Math.abs(z) * bend * 0.4;
    p.setY(i, p.getY(i) + y);
    // torn corner: pull one edge in
    if (x > w * 0.3 && z > d * 0.2) p.setX(i, x - (x - w * 0.3) * 0.6 * hash(seed, 3));
  }
  g.computeVertexNormals();
  return g;
}

/** strew the crash debris round the pod at (x, z) skidding along (dirX, dirZ); gy(x, z) is the ground height */
export function crashDebris(scene: THREE.Object3D, x: number, z: number, dirX: number, dirZ: number, gy: (x: number, z: number) => number, seed = 1): THREE.Group {
  const root = new THREE.Group(); root.name = 'crash-debris';
  const sx = -dirZ, sz = dirX;
  const P = (along: number, side: number) => [x + dirX * along + sx * side, z + dirZ * along + sz * side] as const;
  const put = (o: THREE.Object3D, along: number, side: number, lift = 0, yaw = 0, tilt: [number, number] = [0, 0]) => {
    const [px, pz] = P(along, side); o.position.set(px, gy(px, pz) + lift, pz);
    o.rotation.set(tilt[0], Math.atan2(dirX, dirZ) + yaw, tilt[1]); root.add(o);
    o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    return o;
  };
  const shield = M('metal_rusty', 0x8a7f78), hull = M('panel_hull_white', 0xd2ccbc), band = M('enamel_white', 0xe0803a), steel = M('metal_machined'), chrome = M('metal_machined'), rubber = M('rubber_black'), foil = M('foil_gold', undefined, THREE.DoubleSide);
  // heat-shield tiles along the skid, charred, half buried
  for (let k = 0; k < 7; k++) {
    const along = -2.6 - k * 1.05 - hash(k, seed) * 0.5, side = (hash(k, 2, seed) - 0.5) * 2.6;
    const tile = new THREE.Mesh(crumpled(0.5 + hash(k, 4) * 0.35, 0.4 + hash(k, 5) * 0.3, 0.03, k + seed, 0.06), shield);
    put(tile, along, side, 0.0, hash(k, 6) * 3, [hash(k, 7) * 0.5 - 0.25, hash(k, 8) * 0.4 - 0.2]);
  }
  // crumpled hull panels, one with its orange band
  for (let k = 0; k < 3; k++) {
    const along = -3.5 - k * 2.2, side = (k % 2 ? 1 : -1) * (1.6 + hash(k, 11) * 0.8);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(crumpled(1.1, 0.7, 0.035, k * 3 + seed, 0.12), hull));
    if (k === 1) { const b = new THREE.Mesh(crumpled(1.1, 0.16, 0.04, k * 3 + seed, 0.12), band); b.position.set(0, 0.012, -0.12); g.add(b); }
    put(g, along, side, 0.05, hash(k, 12) * 3, [0.25 * (k % 2 ? 1 : -1), 0.15]);
  }
  // a snapped landing strut: the cylinder, the chrome piston, the torn foot pad
  {
    const g = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 12), hull); cyl.rotation.z = Math.PI / 2; g.add(cyl);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 10), chrome); rod.rotation.z = Math.PI / 2; rod.position.x = 0.7; g.add(rod);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.08, 14), steel); pad.position.set(1.05, -0.05, 0.1); pad.rotation.set(0.3, 0, 1.2); g.add(pad);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), steel); cap.rotation.z = Math.PI / 2; cap.position.x = -0.45; g.add(cap);
    put(g, -5.4, 1.3, 0.1, 0.7, [0, 0.12]);
  }
  // an RCS thruster quad torn off its mount
  {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.3), steel); g.add(box);
    for (const [dx, dy] of [[0.18, 0], [-0.18, 0], [0, 0.17]]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 10, 1, true), shield); c.position.set(dx, dy, 0.18); c.rotation.x = -Math.PI / 2; g.add(c); }
    put(g, -7.6, -0.9, 0.12, 2.1, [0.4, 0.3]);
  }
  // a cable loom spilling out of a torn panel, foil shreds
  {
    const pts = [new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0.4, 0.05, 0.2), new THREE.Vector3(0.9, 0.02, 0.1), new THREE.Vector3(1.3, 0.04, 0.4)];
    for (let k = 0; k < 3; k++) { const c = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().add(new THREE.Vector3(0, k * 0.025, k * 0.04)))); put(new THREE.Mesh(new THREE.TubeGeometry(c, 12, 0.018, 5), rubber), -4.4, -1.4, 0, 0.4 + k * 0.05); }
    for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(crumpled(0.35, 0.25, 0.01, k + 20, 0.05), foil); put(f, -2.2 - k * 1.7, (hash(k, 30) - 0.5) * 3.2, 0.02, hash(k, 31) * 3); }
  }
  // small fragments scattered round the impact
  for (let k = 0; k < 14; k++) {
    const a = hash(k, 40, seed) * Math.PI * 2, r = 2.8 + hash(k, 41, seed) * 3.5;
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.08 + hash(k, 42) * 0.14, 0.03, 0.06 + hash(k, 43) * 0.1), k % 3 ? hull : shield);
    put(f, Math.cos(a) * r - 1, Math.sin(a) * r, 0.015, hash(k, 44) * 3, [hash(k, 45) * 0.6, hash(k, 46) * 0.6]);
  }
  // the ploughed earth heaped along both sides of the furrow (the resource model's soil clods)
  for (let k = 0; k < 10; k++) {
    const along = -1.8 - k * 0.85, side = (k % 2 ? 1 : -1) * (1.15 + hash(k, 50) * 0.3);
    const u = meshesOf(unitOf(k % 3 ? 'soil' : 'topsoil', k % 3, k % 3).M.build());
    u.scale.set(2.2 + hash(k, 51), 1.4 + hash(k, 52) * 0.8, 2.2 + hash(k, 53)); put(u, along, side, -0.03, hash(k, 54) * 3);
  }
  // small pieces cast no shadow (their own merged meshes skip the shadow pass)
  root.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && (m.material === foil || m.material === rubber)) m.castShadow = false; });
  scene.add(root);
  mergeStatic(root, { name: 'debris' });
  return root;
}
