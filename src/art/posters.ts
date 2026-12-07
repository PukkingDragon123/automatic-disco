// The colony's posters as craftable decor (V9.md section 4). The pictures are made by tools/posters (npm run
// posters:build: Blender renders of the game's models over public-domain WPA print elements, four inks, the game's
// pixel faces); this file puts them in the build menu. Each title is a 1 x 1 building 'poster_<id>' (DECOR tab, two
// sheets of paper and an ink bottle) drawn as the Poster Board .glb (tools/blender/models/poster_frame.py, through
// factory/glbMachines.ts GLB_MACHINES) with the poster's wall texture on the board's 'poster' screen node.
// rooms/classify.ts counts every 'poster*' kind as a poster: decor +5 for up to two, and the Memorial wants one.
//
//   POSTERS            the titles (ids match public/posters/posters.json)
//   POSTER_KINDS       their building kinds              posterOf(kind) -> Poster | null
//   posterUrl(id, size) the image: 'codex' 372 x 512 (public/posters/<id>.png), 'wall' 128 x 176 (nearest filtered)
//   registerPosters()  add the buildings (logistics/catalog.ts registerColonyBuildings calls it)
import * as THREE from 'three';
import { registerBuilding, type FDef } from '../factory/defs';
import type { MG } from '../factory/models';
import { L } from '../factory/tex';
import { glbInfo } from '../models/glb';
import { gbuf } from '../gfx/gbuf';

export interface Poster { id: string; title: string; sub: string }
export const POSTERS: Poster[] = [
  { id: 'build_for_the_colony', title: 'BUILD FOR THE COLONY', sub: 'EVERY ARM ON THE LINE' },
  { id: 'keep_em_fed', title: "KEEP 'EM FED", sub: 'A FULL TROUGH IS A FULL SHIFT' },
  { id: 'the_eagle_watches', title: 'THE EAGLE WATCHES', sub: 'REPORT A ROGUE BEAST AT ONCE' },
  { id: 'splice_for_strength', title: 'SPLICE FOR STRENGTH', sub: 'STRONGER STOCK, STRONGER COLONY' },
  { id: 'every_plate_counts', title: 'EVERY PLATE COUNTS', sub: 'SALVAGE THE WRECK PIECE BY PIECE' },
  { id: 'quiet_hands_full_bellies', title: 'QUIET HANDS FULL BELLIES', sub: 'A CALM HERD IS A WORKING HERD' },
  { id: 'care_or_chaos', title: 'CARE OR CHAOS', sub: 'TEND YOUR BEASTS' },
  { id: 'teo_barrera_he_taught_us', title: 'TEO BARRERA HE TAUGHT US', sub: 'REMEMBER THE LESSONS' },
];
/** the board every poster is pasted on, and its screen node */
export const POSTER_MODEL = 'poster_frame';
const NODE = 'poster';
export const posterKind = (id: string) => 'poster_' + id;
export const POSTER_KINDS = POSTERS.map((p) => posterKind(p.id));
export const posterOf = (kind: string): Poster | null => POSTERS.find((p) => posterKind(p.id) === kind) ?? null;

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
export const posterUrl = (id: string, size: 'codex' | 'wall' = 'codex') => BASE + (size === 'wall' ? `posters/wall/${id}.png` : `posters/${id}.png`);

// one material per title, its texture fetched once and sampled nearest (the wall texture is pixel art)
const mats = new Map<string, THREE.Material>();
function material(id: string) {
  let m = mats.get(id);
  if (!m) {
    const t = new THREE.TextureLoader().load(posterUrl(id, 'wall'));
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    m = gbuf(new THREE.MeshLambertMaterial({ map: t }), 1);
    m.name = 'poster:' + id;
    mats.set(id, m);
  }
  return m;
}
let plane: THREE.PlaneGeometry | null = null;

/** the stand-in until the board's .glb arrives (and the build ghost): two posts and the board */
const BOARD_SHAPE = (m: MG) => {
  for (const x of [-0.43, 0.43]) m.box([x, 1.01, 0], [0.07, 2.02, 0.07], L.WOOD);
  m.bbox([0, 1.38, 0.06], [0.84, 1.08, 0.04], L.WOOD, { b: 0.01 });
  m.box([0, 1.38, 0.085], [0.64, 0.88, 0.01], L.CREAM);
};

type Placed = { x: number; y: number; z: number; r: number; rise?: number; kind: string; __poster?: THREE.Mesh };
const hooks = {
  model: BOARD_SHAPE,
  /** paste the poster on the board's screen node (the board itself is the .glb batch's) */
  placed: (b: Placed, f: { render: { group: THREE.Object3D } }) => {
    const p = posterOf(b.kind); if (!p) return;
    const info = glbInfo(POSTER_MODEL), at = info?.nodes?.[NODE]?.at ?? [0, 1.38, 0.07], sz = info?.screens?.[NODE] ?? { w: 0.64, h: 0.88 };
    plane ??= new THREE.PlaneGeometry(1, 1);
    const mesh = new THREE.Mesh(plane, material(p.id));
    mesh.name = 'poster:' + p.id; mesh.scale.set(sz.w, sz.h, 1); mesh.receiveShadow = true;
    // model space to world (as factory/glbMachines.ts toWorld): a few mm proud of the screen quad
    const a = -(b.r & 3) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), z = at[2] + 0.006;
    mesh.position.set(b.x + at[0] * c + z * s, b.y + at[1], b.z - at[0] * s + z * c);
    mesh.rotation.y = a;
    mesh.visible = (b.rise ?? 1) >= 0.99;
    f.render.group.add(mesh);
    b.__poster = mesh;
  },
  /** the sheet goes up when the board has finished rising */
  tick: (b: Placed) => { if (b.__poster) b.__poster.visible = (b.rise ?? 1) >= 0.99; },
  removed: (b: Placed) => { b.__poster?.removeFromParent(); b.__poster = undefined; },
  inspect: (b: Placed) => { const p = posterOf(b.kind); return p ? `<div>${p.title}</div><div>${p.sub}</div>` : ''; },
};

let done = false;
/** add the posters to the build catalogue (once) */
export function registerPosters() {
  if (done) return; done = true;
  for (const p of POSTERS) {
    registerBuilding({
      kind: posterKind(p.id), name: 'Poster: ' + p.title, bcat: 'decor', cat: 'special', w: 1, d: 1, h: 2.1,
      cost: { paper: 2, ink: 1 }, power: 0, hp: 60, input: 'none', output: 'none', solid: false, skill: 'works', work: 1,
      desc: `A colony poster on a timber board: ${p.title}. ${p.sub}. Decor for a room (two posters count); the Memorial wants one.`,
      hooks,
    } as Partial<FDef> & Pick<FDef, 'kind' | 'name' | 'w' | 'd'>);
  }
}
