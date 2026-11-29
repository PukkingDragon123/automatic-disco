// QA for the MERIDIAN's exterior (exterior.ts): ?test=shipext
//   &view=title (the title backdrop's own shot, default) | hero | close | keel | aft | top | port | bow | far
//   &cut=0..1 (roof plates), &low (low quality planet), &hub | &hub=over (the ship hub's own scene, outside | cut away)
// window.__ext.view(name) re-aims the camera; __ext.cut(k); __ext.stats() counts draw calls and triangles.
import * as THREE from 'three';
import type { Engine } from '../../app/engine';
import { settings } from '../../settings';

type View = { dir: [number, number, number]; dist: number; shift?: number; lift?: number };
const VIEWS: Record<string, View> = {
  title: { dir: [0.74, -0.15, 0.64], dist: 80 },
  hero: { dir: [0.9, 0.25, 0.55], dist: 95, shift: 0, lift: 0 },
  close: { dir: [0.85, -0.05, 0.5], dist: 36, shift: 0, lift: 0 },
  bow: { dir: [0.35, 0.12, 1], dist: 48, shift: 0, lift: 0 },
  keel: { dir: [0.45, -0.75, 0.3], dist: 70, shift: 0, lift: 0 },
  aft: { dir: [0.55, 0.2, -0.8], dist: 70, shift: 0, lift: 0 },
  top: { dir: [0.25, 1, -0.15], dist: 85, shift: 0, lift: 0 },
  port: { dir: [-1, 0.18, 0.2], dist: 80, shift: 0, lift: 0 },
  far: { dir: [0.74, -0.15, 0.64], dist: 220, shift: 0, lift: 0 },
  // the recommended title hero: front quarter from a little below, bow, flank, ring and the drive's glow in frame
  hero34: { dir: [0.7, -0.2, 0.69], dist: 76, shift: 0.24, lift: 0.04 },
};
/** the recommended title light rig (SHIP EXTERIOR v8): a hard star, deep shade, a weak planetshine, a cool rim */
export const RIG = { key: 4.6, hemi: 0.06, fill: 0.3, rim: 1.4, shadow: 42, map: 4096, kr: 0.85, ku: 0.7, kf: -0.35 };

export async function testShipExt(engine: Engine, P: URLSearchParams) {
  if (P.has('low')) settings.quality = 'low';
  const w = window as unknown as Record<string, unknown>;
  if (P.has('hub')) {
    const { ShipHub } = await import('./hub');
    const hub = new ShipHub(engine, { inside: P.get('hub') === 'over' });
    engine.setScreen(hub); engine.start();
    w.__ext = { hub, stats: () => stats(engine) };
    w.__done = true;
    return;
  }
  const { TitleBackdrop } = await import('../../ui/title/backdrop');
  const bd = new TitleBackdrop(engine.renderer);
  const cut = Number(P.get('cut') ?? 0);
  const rig = (o: Partial<typeof RIG> = {}) => {
    const r = { ...RIG, ...o }, b = bd as unknown as Record<string, THREE.Light & { shadow?: THREE.LightShadow }>;
    b.key.intensity = r.key; b.hemi.intensity = r.hemi; b.fill.intensity = r.fill; b.rim.intensity = r.rim;
    const sc = b.key.shadow!.camera as THREE.OrthographicCamera; sc.left = sc.bottom = -r.shadow; sc.right = sc.top = r.shadow; sc.far = 200; sc.updateProjectionMatrix();
    b.key.shadow!.mapSize.set(r.map, r.map); b.key.shadow!.map?.dispose(); (b.key.shadow as unknown as { map: null }).map = null;
    bd.tune({ kr: r.kr, ku: r.ku, kf: r.kf });
  };
  if (P.has('rig')) rig();
  bd.exterior.setCut(cut);
  const view = (name: string) => {
    const v = VIEWS[name] ?? VIEWS.title;
    bd.tune({ camDir: v.dir, dist: v.dist, ...(v.shift !== undefined ? { shift: v.shift } : {}), ...(v.lift !== undefined ? { lift: v.lift } : {}) });
  };
  view(P.get('view') ?? 'title');
  engine.setScreen({
    update: (dt) => bd.update(dt, engine.w, engine.h),
    render: (post, t) => bd.render(post, t),
    resize: (W, H) => bd.layout(W / Math.max(1, H)),
    dispose: () => bd.dispose(),
  });
  engine.start();
  w.__ext = { bd, view, rig, cut: (k: number) => bd.exterior.setCut(k), stats: () => stats(engine), ship: bd.exterior };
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
