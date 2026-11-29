// ICONS v8 · THE REGISTRY. Every icon name the game asks for (hud7/icons3d `hudIconBitmap`, the research atlas through
// ICON3D_ALIAS, the ship rooms, the map, the empire board, the troops board, the tracker, the talk choices) resolves
// here to a detailed studio model (models8), or, for a name not rebuilt yet, to its older kit model converted to
// physically based materials (pbrify); either way it is photographed by the icon studio (studio.ts) at the device's
// resolution and cached per (name, state, size, pose).
//   iconModel(name, state?) -> Object3D | null      (a fresh model, yours to bake and free)
//   iconBitmap(name, px, state?, o?) -> canvas | null   (cached)       iconURL(name, px, state?, o?) -> data URL
//   setLegacyIconBuilder(f)                          (hud7/icons3d hands over the older models)
//   ICONS8_NAMES                                     (the rebuilt names)
import * as THREE from 'three';
import { bake, pbrify, type BakeOpts } from './studio';
import { freeModel } from './kit';
import { MODELS8 } from './models8';

export { bake, pbrify, IconLive, studio, type BakeOpts } from './studio';
export const ICONS8_NAMES = Object.keys(MODELS8);
let legacy: ((name: string, state: string) => THREE.Object3D | null) | null = null;
/** the older kit models (hud7/icons3d) for names without a studio model yet */
export function setLegacyIconBuilder(f: (name: string, state: string) => THREE.Object3D | null) { legacy = f; }

/** a fresh model for an icon name (null: unknown) */
export function iconModel(name: string, state = ''): THREE.Object3D | null {
  const f = MODELS8[name]; if (f) return f(state);
  const old = legacy?.(name, state); if (!old) return null;
  return pbrify(old);
}
const cache = new Map<string, HTMLCanvasElement>();
const urls = new Map<string, string>();
/** the icon as a finished bitmap, px x px device pixels (cached) */
export function iconBitmap(name: string, px: number, state = '', o: BakeOpts = {}): HTMLCanvasElement | null {
  px = Math.max(8, Math.round(px));
  const key = `${name}|${state}|${px}|${JSON.stringify(o)}`;
  const hit = cache.get(key); if (hit) return hit;
  const root = iconModel(name, state); if (!root) return null;
  const cv = bake(root, px, px, o);
  freeModel(root);
  cache.set(key, cv);
  return cv;
}
export function iconURL(name: string, px: number, state = '', o: BakeOpts = {}): string {
  const key = `${name}|${state}|${px}|${JSON.stringify(o)}`;
  let u = urls.get(key); if (u) return u;
  const b = iconBitmap(name, px, state, o); u = b ? b.toDataURL('image/png') : ''; urls.set(key, u);
  return u;
}
