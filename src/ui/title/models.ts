// The title's 3D icons (rendered live through the UI kit's ModelView: toon materials, black ink outline, they turn
// and react when pointed at). Never drawn glyphs: every icon is a small model.
//   navModel('continue' | 'new' | 'load' | 'settings' | 'codex' | 'quit')
//   worldModel(planet)   a small globe painted from a world's real regions (biome colours, seas, ice, borders)
import * as THREE from 'three';
import { toon } from '../kit/model3d';
import { gearGeo } from '../kit/hardware';
import { mPod } from '../../ship/screen/icons3d';
import { BIOME_COL, type Planet } from '../../world/planet';

const B = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, p?: THREE.Object3D) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p?.add(o); return o; };
const C = (r0: number, r1: number, h: number, seg: number, m: THREE.Material, x = 0, y = 0, z = 0, p?: THREE.Object3D) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); p?.add(o); return o; };

const SEA = new Set(['ocean', 'reef', 'archipelago']);
const texCache = new Map<number, THREE.DataTexture>();
/** an equirect map of a world's regions (warped borders, seas, ice caps), 128 x 64 */
function worldTex(p: Planet): THREE.DataTexture {
  const hit = texCache.get(p.seed); if (hit) return hit;
  const W = 128, H = 64, data = new Uint8Array(W * H * 4);
  const Cs = p.regions.map((r) => new THREE.Vector3(...r.c).normalize());
  const h3 = (x: number, y: number, z: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + p.seed * 0.013) * 43758.5453; return v - Math.floor(v); };
  const vn = (x: number, y: number, z: number, s: number) => h3(Math.floor(x * s), Math.floor(y * s), Math.floor(z * s));
  const n = new THREE.Vector3(), q = new THREE.Vector3();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W, v = (j + 0.5) / H, phi = u * Math.PI * 2, th = (1 - v) * Math.PI;
    n.set(-Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
    q.set(n.x + (vn(n.x, n.y, n.z, 5) - 0.5) * 0.25, n.y + (vn(n.y, n.z, n.x, 5) - 0.5) * 0.25, n.z + (vn(n.z, n.x, n.y, 5) - 0.5) * 0.25).normalize();
    let b1 = -2, b2 = -2, k1 = 0;
    for (let k = 0; k < Cs.length; k++) { const d = q.dot(Cs[k]); if (d > b1) { b2 = b1; b1 = d; k1 = k; } else if (d > b2) b2 = d; }
    const r = p.regions[k1];
    let col = BIOME_COL[r.biome];
    let k = 0.85 + (vn(n.x, n.y, n.z, 13) - 0.5) * 0.2;
    if (SEA.has(r.biome) && vn(n.x, n.y, n.z, 7) < 0.8) { col = 0x1e4a5e; k = 0.9 + (vn(n.x, n.y, n.z, 9) - 0.5) * 0.12; }
    if (Math.abs(n.y) > 0.88) { col = 0xdfe6ea; k = 0.95; }
    if (b1 - b2 < 0.015) k *= 0.7;
    const o = (j * W + i) * 4;
    data[o] = Math.min(255, ((col >> 16) & 255) * k * 1.15); data[o + 1] = Math.min(255, ((col >> 8) & 255) * k * 1.15); data[o + 2] = Math.min(255, (col & 255) * k * 1.15); data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat); t.colorSpace = THREE.NoColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
  texCache.set(p.seed, t);
  return t;
}
/** a world in miniature: its globe, a thin orbit ring, a beacon where the expedition is */
export function worldModel(p: Planet | null, o: { ring?: boolean; beacon?: boolean } = {}): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), p ? toon({ map: worldTex(p), gloss: 0.15, rim: 0.35 }) : toon({ color: 0x4a7a8a, gloss: 0.15, rim: 0.35 }));
  s.name = 'globe'; s.position.y = 1; g.add(s);
  if (o.ring !== false) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.035, 4, 72), toon({ color: 0xd8b070, metal: 0.6, gloss: 0.5 })); r.rotation.set(Math.PI / 2 - 0.4, 0, 0.3); r.position.y = 1; r.name = 'ring'; g.add(r); }
  if (o.beacon !== false) {
    const b = new THREE.Group(); b.name = 'beacon'; b.position.set(0, 1, 0); g.add(b);
    const stem = C(0.035, 0.035, 0.5, 6, toon({ color: 0x30343a, metal: 0.6 }), 0, 1.2, 0, b); void stem;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), toon({ color: 0xff9a30, emissive: 0xff7a10, emissiveK: 1.4 })); lamp.position.y = 1.48; b.add(lamp);
    b.rotation.set(-0.5, 0, 0.35);
  }
  return g;
}
/** a data cartridge: the expedition logs (LOAD) */
function mCartridge(): THREE.Group {
  const g = new THREE.Group(), body = toon({ color: 0x3a4048, metal: 0.5, gloss: 0.45 }), edge = toon({ color: 0x23272c, metal: 0.4 });
  const lab = toon({ color: 0xe8dcb8 }), brass = toon({ color: 0xd8a848, metal: 0.85, gloss: 0.7 }), orange = toon({ color: 0xd8662a, gloss: 0.4 });
  B(1.2, 1.5, 0.34, body, 0, 0.75, 0, g);
  B(1.24, 0.12, 0.38, edge, 0, 1.46, 0, g);
  B(0.9, 0.5, 0.04, lab, 0, 1.05, 0.18, g);
  B(0.9, 0.08, 0.045, orange, 0, 1.24, 0.185, g);
  for (let i = 0; i < 3; i++) B(0.6 - i * 0.14, 0.035, 0.05, toon({ color: 0x6a604a }), -0.1 + i * 0.07, 1.04 - i * 0.1, 0.19, g);
  // the window with its two reels
  B(0.76, 0.34, 0.04, toon({ color: 0x0e1418, gloss: 0.9 }), 0, 0.5, 0.17, g);
  for (const x of [-0.2, 0.2]) { const r = C(0.12, 0.12, 0.05, 14, toon({ color: 0xc8ccd0, metal: 0.8 }), x, 0.5, 0.19, g); r.rotation.x = Math.PI / 2; r.name = 'reel'; }
  for (let i = 0; i < 6; i++) B(0.08, 0.14, 0.12, brass, -0.35 + i * 0.14, 0.03, 0, g);
  return g;
}
/** two meshed gears on a plate (SETTINGS) */
function mGears(): THREE.Group {
  const g = new THREE.Group();
  const plate = B(1.6, 0.1, 1.1, toon({ color: 0x3a4048, metal: 0.4 }), 0, 0.05, 0, g); void plate;
  const a = new THREE.Mesh(gearGeo(0.55, 12, 0.14, 0.2), toon({ color: 0xc8ccd0, metal: 0.85, gloss: 0.7 })); a.rotation.x = -Math.PI / 2; a.position.set(-0.3, 0.2, -0.05); a.name = 'gA'; g.add(a);
  const b = new THREE.Mesh(gearGeo(0.36, 8, 0.16, 0.24), toon({ color: 0xd8a848, metal: 0.85, gloss: 0.7 })); b.rotation.x = -Math.PI / 2; b.position.set(0.5, 0.22, 0.12); b.name = 'gB'; g.add(b);
  for (const [x, z] of [[-0.3, -0.05], [0.5, 0.12]]) C(0.07, 0.07, 0.3, 8, toon({ color: 0x23272c }), x, 0.25, z, g);
  return g;
}
export function animGears(root: THREE.Object3D, t: number, hot: boolean) {
  const s = hot ? 2.4 : 0.5, a = root.getObjectByName('gA'), b = root.getObjectByName('gB');
  if (a) a.rotation.z = t * s; if (b) b.rotation.z = -t * s * 1.5 + 0.2;
}
/** a bound field journal with brass corners (CODEX) */
function mBook(): THREE.Group {
  const g = new THREE.Group(), cover = toon({ color: 0x2e4a5a, gloss: 0.35 }), pages = toon({ color: 0xece2c6 }), brass = toon({ color: 0xd8a848, metal: 0.85, gloss: 0.7 });
  B(1.3, 0.1, 1.6, cover, 0, 0.05, 0, g);
  B(1.22, 0.26, 1.52, pages, 0.02, 0.23, 0, g);
  B(1.3, 0.1, 1.6, cover, 0, 0.41, 0, g);
  B(0.1, 0.46, 1.6, cover, -0.63, 0.23, 0, g);
  for (const [x, z] of [[0.6, 0.75], [0.6, -0.75]]) { B(0.16, 0.12, 0.16, brass, x, 0.42, z, g); B(0.16, 0.12, 0.16, brass, x, 0.04, z, g); }
  B(0.5, 0.03, 0.5, toon({ color: 0xd8662a, gloss: 0.4 }), 0.05, 0.47, 0, g);
  const roundel = C(0.16, 0.16, 0.035, 18, brass, 0.05, 0.49, 0, g); void roundel;
  B(0.06, 0.02, 0.5, toon({ color: 0xb02a22 }), 0.4, 0.47, 0.35, g);
  return g;
}
/** the main power switch: a knife lever on a plate (QUIT) */
function mSwitch(): THREE.Group {
  const g = new THREE.Group(), plate = toon({ color: 0x4a4f53, metal: 0.5, gloss: 0.4 }), dark = toon({ color: 0x1a1d20 }), red = toon({ color: 0xc83a2a, gloss: 0.5 }), steel = toon({ color: 0xc8ccd0, metal: 0.85, gloss: 0.6 });
  B(1.0, 1.4, 0.16, plate, 0, 0.7, 0, g);
  B(0.86, 0.12, 0.17, toon({ color: 0xd8b040 }), 0, 1.24, 0.01, g);
  for (const [x, y] of [[-0.4, 0.1], [0.4, 0.1], [-0.4, 1.3], [0.4, 1.3]]) C(0.05, 0.05, 0.05, 8, steel, x, y, 0.09, g).rotation.x = Math.PI / 2;
  B(0.4, 0.2, 0.2, dark, 0, 0.42, 0.14, g);
  const lever = new THREE.Group(); lever.name = 'lever'; lever.position.set(0, 0.42, 0.22); g.add(lever);
  B(0.07, 0.62, 0.07, steel, 0, 0.3, 0, lever);
  B(0.36, 0.12, 0.14, red, 0, 0.62, 0, lever);
  lever.rotation.x = -0.35;
  return g;
}
export function animSwitch(root: THREE.Object3D, _t: number, hot: boolean) { const l = root.getObjectByName('lever'); if (l) l.rotation.x += ((hot ? 0.55 : -0.35) - l.rotation.x) * 0.25; }
export function animWorld(root: THREE.Object3D, t: number, hot: boolean) {
  const r = root.getObjectByName('ring'); if (r) r.rotation.z = 0.3 + t * (hot ? 0.8 : 0.2);
  const b = root.getObjectByName('beacon'); if (b) { const s = 1 + Math.max(0, Math.sin(t * 5)) * 0.18; b.scale.setScalar(s); }
}

export type NavId = 'continue' | 'new' | 'load' | 'settings' | 'codex' | 'quit';
export function navModel(id: NavId, world: Planet | null): THREE.Group {
  if (id === 'continue') return worldModel(world);
  if (id === 'new') return mPod();
  if (id === 'load') return mCartridge();
  if (id === 'settings') return mGears();
  if (id === 'codex') return mBook();
  return mSwitch();
}
export function navAnim(id: NavId): ((r: THREE.Object3D, t: number, hot: boolean) => void) | undefined {
  return id === 'settings' ? animGears : id === 'quit' ? animSwitch : id === 'continue' ? animWorld : undefined;
}
