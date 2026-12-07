// QA for the MERIDIAN's exterior (exterior.ts) in space.html: ?test=shipext (the hub's own scene from outside, its
// title shot) or &hub=over (the roof plates off, the cutaway). &low: low quality.
// window.__ext.stats() counts draw calls and triangles; window.__ext.hub is the ShipHub.
// (V9: ODDWORLD's title no longer shows the ship, so the old title-backdrop views went with it.)
import * as THREE from 'three';
import type { Engine } from '../../app/engine';
import { settings } from '../../settings';

export async function testShipExt(engine: Engine, P: URLSearchParams) {
  if (P.has('low')) settings.quality = 'low';
  const w = window as unknown as Record<string, unknown>;
  const { ShipHub } = await import('./hub');
  const hub = new ShipHub(engine, { inside: P.get('hub') === 'over' });
  engine.setScreen(hub); engine.start();
  w.__ext = { hub, stats: () => stats(engine), count: () => countExterior(hub.scene) };
  w.__done = true;
}

function stats(engine: Engine) {
  const i = engine.renderer.info;
  return { calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, texs: i.memory.textures, fps: Math.round(engine.fps) };
}

/** counts what the exterior root holds: meshes (draw calls before culling), instanced, triangles, materials */
export function countExterior(root: THREE.Object3D) {
  let meshes = 0, inst = 0, tris = 0; const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    meshes++; if ((m as THREE.InstancedMesh).isInstancedMesh) inst++;
    const g = m.geometry as THREE.BufferGeometry, n = g.index ? g.index.count : g.attributes.position.count;
    tris += (n / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => mats.add(x));
  });
  return { meshes, inst, tris: Math.round(tris), mats: mats.size };
}
