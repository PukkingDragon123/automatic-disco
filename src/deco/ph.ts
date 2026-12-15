// DECO · the Poly Haven deco models (CC0, restyled by tools/deco/ph2px.py: pixel, density 32, outline; CREDITS.md
// "Deco") and the pictures (the colony posters, the hub's prints and photos), as geometry that draws with the deco
// atlas' one material. Sizes are known before a file arrives (ph.gen.ts).
//   PH_IDS, phSize(id) -> [w, h, d] | null      loadPh(id) -> Promise<geometry | null>   phReady(id) -> geometry | null
//   PICS, loadPic(name) -> Promise<geometry>     a picture card w x h metres facing +z, bottom edge at y = 0
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PH_GEN } from './ph.gen';
import { decoAtlas, type DecoRect } from './atlas';

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
export const PH_IDS = Object.keys(PH_GEN);
export const phSize = (id: string): [number, number, number] | null => { const r = PH_GEN[id]; return r ? [r[0], r[1], r[2]] : null; };
export const phName = (id: string) => PH_GEN[id]?.[4] ?? id;

const ready = new Map<string, THREE.BufferGeometry | null>();
const pending = new Map<string, Promise<THREE.BufferGeometry | null>>();
let loader: GLTFLoader | null = null;

/** the deco attributes every deco geometry carries: a white tint, its atlas rect, no glow */
function decorate(g: THREE.BufferGeometry, r: DecoRect, emis = 0) {
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3).fill(1), atl = new Float32Array(n * 4), fx = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { atl[i * 4] = r.u0; atl[i * 4 + 1] = r.v0; atl[i * 4 + 2] = r.du; atl[i * 4 + 3] = r.dv; fx[i * 2] = emis; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aAtlas', new THREE.BufferAttribute(atl, 4));
  g.setAttribute('aFx', new THREE.BufferAttribute(fx, 2));
  if (!g.index) { const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

export const phReady = (id: string) => ready.get(id) ?? null;
export function loadPh(id: string): Promise<THREE.BufferGeometry | null> {
  if (ready.has(id)) return Promise.resolve(ready.get(id)!);
  let p = pending.get(id);
  if (p) return p;
  if (!PH_GEN[id]) return Promise.resolve(null);
  loader ??= new GLTFLoader();
  p = loader.loadAsync(`${BASE}models/deco/ph/${id}.glb`).then((gl) => {
    gl.scene.updateMatrixWorld(true);
    let mesh: THREE.Mesh | null = null;
    gl.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
    if (!mesh) return null;
    const m = mesh as THREE.Mesh, map = (m.material as THREE.MeshStandardMaterial).map;
    const img = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
    const r = img ? decoAtlas().put('ph:' + id, img, img.width, img.height) : null;
    if (!r) return null;
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) { const a = m.geometry.getAttribute(k); if (a) g.setAttribute(k, a.clone()); }
    if (m.geometry.index) g.setIndex(m.geometry.index.clone());
    g.applyMatrix4(m.matrixWorld);
    m.geometry.dispose(); map?.dispose(); (m.material as THREE.Material).dispose();
    return decorate(g, r);
  }).catch((e) => { console.warn('deco model', id, e); return null; }).then((g) => { ready.set(id, g); return g; });
  pending.set(id, p);
  return p;
}

// ------------------------------------------------------------------ pictures
/** name -> [url, px w, px h, metres wide]: the colony posters (tools/posters, 128 x 176 wall prints) and the hub's
 *  prints, charts and photos (CREDITS.md "Real pictures"), copied to public/models/deco/pics */
const POSTERS = ['build_for_the_colony', 'care_or_chaos', 'every_plate_counts', 'keep_em_fed', 'quiet_hands_full_bellies', 'splice_for_strength', 'teo_barrera_he_taught_us', 'the_eagle_watches'];
const PRINTS = ['rug_96x64', 'oilstain_48x48', 'pegboard_100x60', 'clock_40x40', 'scorch_64x64', 'band_60x80', 'bio_60x80', 'calendar_56x80', 'chart_60x80', 'earth_60x80', 'eye_48x80', 'firstaid_56x75', 'kid_42x54', 'mars_80x60', 'menu_60x80', 'nebula_60x80', 'ph_aurora_28x36', 'ph_crew2_28x36', 'ph_crew_36x28', 'ph_earth_36x28', 'ph_himal_36x28', 'ph_mars_36x28', 'ph_ship_36x28', 'ph_wave_36x28', 'pinup_80x60', 'planet_60x80', 'reactor_80x60', 'safety_60x80', 'saturn_60x80', 'tools_60x80', 'unaa_60x80'];
export const PICS: Record<string, [string, number, number, number]> = {};
for (const p of POSTERS) PICS['poster_' + p] = [`${BASE}posters/wall/${p}.png`, 128, 176, 0.56];
for (const p of PRINTS) {
  const [, name, w, h] = /^(.*)_(\d+)x(\d+)$/.exec(p)!;
  PICS[name] = [`${BASE}models/deco/pics/${p}.png`, +w, +h, name.startsWith('ph_') ? 0.16 : +w / 140];
}
export const PIC_NAMES = Object.keys(PICS);
export const picSize = (name: string): [number, number] => { const p = PICS[name]; return p ? [p[3], (p[3] * p[2]) / p[1]] : [0.4, 0.5]; };

const picReady = new Map<string, Promise<THREE.BufferGeometry | null>>();
/** a picture card (a quad, 2 mm proud of what it hangs on), w x h metres facing +z with its bottom edge at y = 0 */
export function loadPic(name: string): Promise<THREE.BufferGeometry | null> {
  let p = picReady.get(name);
  if (p) return p;
  const rec = PICS[name];
  if (!rec) return Promise.resolve(null);
  p = new Promise<HTMLImageElement | null>((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = rec[0]; }).then((im) => {
    if (!im) return null;
    const r = decoAtlas().put('pic:' + name, im, im.naturalWidth || rec[1], im.naturalHeight || rec[2]);
    if (!r) return null;
    const [w, h] = picSize(name);
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(0, h / 2, 0.002);
    // PlaneGeometry's uv v runs up; the atlas rect's v runs down from its top row
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    return decorate(g, r);
  });
  picReady.set(name, p);
  return p;
}
