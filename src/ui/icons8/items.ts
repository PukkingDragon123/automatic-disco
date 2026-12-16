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
import { setItemPicture } from '../../factory/items';
import { bake, dpr } from './studio';
import { freeModel } from './kit';
import { pxURL } from './px';
import { PX } from './px.gen';

const mats = new Map<string, THREE.Material>();
function itemMat(k: string): THREE.Material {
  let m = mats.get(k); if (m) return m;
  const c = keyCode(k), fl = cFlags(c), metal = !!(fl & F_METAL), glass = !!(fl & F_GLASS), gloss = !!(fl & F_GLOSS);
  let map: THREE.Texture | null = null, emap: THREE.Texture | null = null;
  if (hasMat(k)) { const t = colorTex(k, 160); map = t.clone(); map.magFilter = THREE.NearestFilter; map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; map.needsUpdate = true; const e = emitTex(k, 160); if (e) { emap = e.clone(); emap.needsUpdate = true; } }
  m = new THREE.MeshPhysicalMaterial({
    map, color: map ? 0xffffff : colorOf(c), flatShading: true,
    metalness: metal ? 0.45 : 0, roughness: metal ? 0.5 : glass ? 0.2 : gloss ? 0.45 : 0.85, envMapIntensity: metal ? 0.8 : 0.6,
    clearcoat: 0, clearcoatRoughness: 0.18, transparent: glass, opacity: glass ? 0.82 : 1,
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

// ------------------------------------------------------------------ the game's itemIcon through the studio

const dprI = dpr;
const masters = new Map<string, string>(), pics = new Map<string, string>();
/** the item's picture as a PNG data URL, m x m device px (cached) */
function master(id: string, m: number): string | null {
  const k = id + '|' + m; let u = masters.get(k); if (u !== undefined) return u || null;
  const root = itemModel(id); if (!root) { masters.set(k, ''); return null; }
  try { u = bake(root, m, m).toDataURL('image/png'); } catch { u = ''; }
  freeModel(root); masters.set(k, u); return u || null;
}
const pow2 = (v: number) => Math.min(256, Math.max(32, 2 ** Math.ceil(Math.log2(Math.max(1, v)))));
/** an <img>-ready URL whose natural size is `natural` css px but whose pixels are the device's (an SVG holding a
 *  studio PNG at the next power of two), so callers that size by the natural size, and canvases, keep working */
export function itemPictureURL(id: string, natural: number): string | null {
  // V9 4.1: items are 32 x 32 pixel sprites (tools/icons), shown at a whole multiple; the studio photo is the fallback
  const sp = pxURL('item:' + id, natural); if (sp) return sp;
  if (!FORMS[id]) return null;
  const m = pow2(natural * dprI()), k = id + '|' + natural + '|' + m;
  let u = pics.get(k); if (u) return u;
  const png = master(id, m); if (!png) return null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${natural}" height="${natural}" viewBox="0 0 ${m} ${m}"><image width="${m}" height="${m}" xlink:href="${png}" href="${png}"/></svg>`;
  u = 'data:image/svg+xml;base64,' + btoa(svg); pics.set(k, u);
  return u;
}
setItemPicture(itemPictureURL);
// the two common sizes are baked in idle time after boot (a stores window full of items opens without a stall)
setTimeout(() => {
  const ric = (globalThis as unknown as { requestIdleCallback?: (f: (d: { timeRemaining(): number }) => void, o?: { timeout: number }) => number }).requestIdleCallback;
  const todo: [string, number][] = []; for (const id of Object.keys(FORMS)) if (!PX['item:' + id]) for (const n of [32, 64]) todo.push([id, pow2(n * dprI())]);
  if (!todo.length) return;
  const step = (d?: { timeRemaining(): number }) => { do { const [id, m] = todo.shift()!; master(id, m); } while (todo.length && d && d.timeRemaining() > 10); if (todo.length) { if (ric) ric(step, { timeout: 3000 }); else setTimeout(step, 80); } };
  if (ric) ric(step, { timeout: 3000 }); else setTimeout(step, 80);
}, 15000);
