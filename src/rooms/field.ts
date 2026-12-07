// The FIELD zone (V9 2.7: the crop plot's successor; V9 2.6: Field (+50% with fertilizer) -> grass -> Feed Mixer).
// A field is dragged as a rectangle of 1 m tiles in build mode (a run: each tile is a construction-site job, 1 soil
// and 0.5 s of tilling once the soil is on site). A tilled tile is three soil ridges with a row of grass on each; the
// grass comes up over GROW_S (two thirds of that while the stores hold fertilizer, which a cut uses up at one per
// four cuts) and stands ripe until it is cut. The pod's drones cut ripe tiles (rooms/supply.ts) and fly the crop
// home: FIELD_YIELD per tile (the grass item once production adds it, leaves until then).
//   fieldHooks()               the FDef hooks: the tile's mesh, its growth, its inspect line
//   ripeFields(f) / cutField(f, b)   what the drones read and do
//   fieldModel()               a patch of tiles (the catalogue's card)
//   fieldGhostGeo()            the bed alone (factory/build.ts: a field tile's ghost while it is a site)
import * as THREE from 'three';
import { GeoBuf, type FaceOpts } from './render/geo';
import { matMaterial, matInfo } from '../gfx/mat';
import { ITEMS } from '../factory/items';

export const GROW_S = 150;
/** the crop one tile gives when it is cut */
export const FIELD_YIELD = (): Record<string, number> => (ITEMS['grass' as keyof typeof ITEMS] ? { grass: 2 } : { leaves: 2 });

interface FieldB { x: number; y: number; z: number; r: number; dead: boolean; id: number; grow?: number; feed?: number; __field?: { root: THREE.Group; crop: THREE.Mesh } }
interface FactoryLike { render: { group: THREE.Object3D }; buildings: FieldB[]; count(id: string): number; take(id: string, n: number): boolean; put(id: string, n: number, x?: number, z?: number): number; g: { fx: { burst(x: number, y: number, z: number, n: number, col: number, o?: object): void } } }

let soilM: THREE.Material | null = null, cropM: THREE.Material | null = null;
let bedGeo: THREE.BufferGeometry | null = null, cropGeo: THREE.BufferGeometry | null = null;
const rep = (name: string): [number, number] => { const i = matInfo(name); return i ? [i.mw, i.mh] : [1, 1]; };
/** the tilled bed: a trodden rim and three ridges with furrows between (soil, at its painted 32 px/m) */
function bed(): THREE.BufferGeometry {
  if (bedGeo) return bedGeo;
  const b = new GeoBuf(), o: FaceOpts = { rep: rep('soil'), grain: 'x' };
  const M = new THREE.Matrix4();
  // the bed under the ridges, a touch proud of the ground so the terrain does not show through the furrows
  b.box(0.98, 0.06, 0.98, M.clone().makeTranslation(0, 0.03, 0), { ...o, tint: 0.82 });
  for (let k = 0; k < 3; k++) {
    const z = -0.33 + k * 0.33;
    // a ridge: a low triangular prism along x, its top slightly rounded by a second, narrower one
    b.prism([[-0.15, 0], [0.15, 0], [0.05, 0.09], [-0.05, 0.09]], 0.96, new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(0, 0.06, z)), { ...o, tint: k === 1 ? 1 : 0.94 });
  }
  return (bedGeo = b.build());
}
/** a row of grass on each ridge: tapered blades fanned out in tufts (drawn at full height, scaled by growth) */
function crop(): THREE.BufferGeometry {
  if (cropGeo) return cropGeo;
  const b = new GeoBuf(), [ru, rv] = rep('q_grass_tall');
  let s = 7;
  const rnd = () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return s / 4294967296; };
  for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) {
    const x = -0.4 + i * 0.2 + (rnd() - 0.5) * 0.06, z = -0.33 + k * 0.33 + (rnd() - 0.5) * 0.05;
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI + rnd() * 0.5, lean = 0.12 + rnd() * 0.2, h = 0.32 + rnd() * 0.18, w = 0.035;
      const M = new THREE.Matrix4().makeRotationY(a).premultiply(new THREE.Matrix4().makeTranslation(x, 0.14, z));
      const tip: [number, number, number] = [0, h, lean * 0.5];
      const uv = (p: [number, number, number]): [number, number] => [(p[0] + x + 0.5) / ru, p[1] / rv];
      b.poly([[-w, 0, 0], [w, 0, 0], tip], [0, 0.3, 1], uv, [0.8 + rnd() * 0.25, 0.9 + rnd() * 0.15, 0.75], M);
      b.poly([[w, 0, 0], [-w, 0, 0], tip], [0, 0.3, -1], uv, [0.7, 0.8, 0.65], M);
    }
  }
  return (cropGeo = b.build());
}
function mats() {
  if (!soilM) { soilM = matMaterial('soil', { uv: 'uv', hd: 2 }); (soilM as THREE.MeshLambertMaterial).vertexColors = true; }
  if (!cropM) { cropM = matMaterial('q_grass_tall', { uv: 'uv', hd: 2, transparent: false }); (cropM as THREE.MeshLambertMaterial).vertexColors = true; }
  return { soilM, cropM };
}
const growScale = (k: number) => 0.08 + 0.92 * Math.min(1, k);
/** the tilled bed alone, centred on its tile (a field tile's construction-site ghost) */
export const fieldGhostGeo = () => bed();

export function fieldHooks() {
  return {
    // the instanced factory model is an empty footing: the tile is its own textured mesh
    model: (m: { box(c: [number, number, number], s: [number, number, number], layer: number): void }) => { m.box([0, -3, 0], [0.01, 0.01, 0.01], 6); },
    placed: (b: FieldB, f: FactoryLike) => {
      const { soilM, cropM } = mats();
      const root = new THREE.Group(); root.name = 'field-tile';
      const bm = new THREE.Mesh(bed(), soilM); bm.receiveShadow = true;
      const cm = new THREE.Mesh(crop(), cropM); cm.castShadow = true; cm.receiveShadow = true;
      root.add(bm, cm);
      root.position.set(b.x, b.y - 0.02, b.z); root.rotation.y = ((b.id * 7) % 2) * Math.PI;
      b.grow ??= 0; cm.scale.set(1, growScale(b.grow), 1);
      f.render.group.add(root);
      b.__field = { root, crop: cm };
    },
    removed: (b: FieldB) => { b.__field?.root.removeFromParent(); b.__field = undefined; },
    tick: (b: FieldB, dt: number, f: FactoryLike) => {
      if (dt <= 0) return;
      const k0 = b.grow ?? 0;
      if (k0 >= 1) return;
      const fed = (b.feed ?? 0) > 0 ? 1.5 : 1;
      b.grow = Math.min(1, k0 + (dt / GROW_S) * fed);
      const v = b.__field; if (v) v.crop.scale.set(1, growScale(b.grow), 1);
      if (b.grow >= 1 && k0 < 1) f.g.fx.burst(b.x, b.y + 0.4, b.z, 3, 0x9ec46a, { speed: 0.4, up: 0.6, size: 2, life: 0.6 });
    },
    inspect: (b: FieldB) => (b.grow ?? 0) >= 1 ? 'Ripe: the pod\'s drones cut it.' : `Growing: ${Math.round((b.grow ?? 0) * 100)}%${(b.feed ?? 0) > 0 ? ' (fertilized)' : ''}`,
  };
}

/** a 3 x 2 m patch of ripe tiles on its own (the build catalogue's card) */
export function fieldModel(): THREE.Group {
  const { soilM, cropM } = mats(), g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const bm = new THREE.Mesh(bed(), soilM), cm = new THREE.Mesh(crop(), cropM);
    const x = (i % 3) - 1, z = Math.floor(i / 3) - 0.5;
    bm.position.set(x, 0, z); cm.position.set(x, 0, z); cm.scale.y = growScale(i === 4 ? 0.5 : 1);
    cm.castShadow = true; bm.receiveShadow = true;
    g.add(bm, cm);
  }
  return g;
}
/** the ripe field tiles (the drones cut them) */
export const ripeFields = (f: { buildings: { kind: string; dead: boolean }[] }) => f.buildings.filter((b) => b.kind === 'field' && !b.dead && ((b as unknown as FieldB).grow ?? 0) >= 1) as unknown as FieldB[];
/** cut a ripe tile: its crop (what the drone carries home) and a fresh start, fertilized while the stores have it */
export function cutField(f: FactoryLike, b: FieldB): Record<string, number> {
  if ((b.grow ?? 0) < 1) return {};
  b.grow = 0;
  if ((b.feed ?? 0) > 0) b.feed! -= 1;
  else if (ITEMS['fertilizer' as keyof typeof ITEMS] && f.count('fertilizer') > 0 && f.take('fertilizer', 1)) b.feed = 3;
  const v = b.__field; if (v) v.crop.scale.set(1, growScale(0), 1);
  f.g.fx.burst(b.x, b.y + 0.25, b.z, 6, 0x8fae55, { speed: 1.1, up: 1.2, size: 2.4, life: 0.5, grav: 6 });
  return FIELD_YIELD();
}
