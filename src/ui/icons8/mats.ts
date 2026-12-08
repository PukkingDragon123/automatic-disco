// ICONS v8 · MATERIALS. Physically based materials for the icon models, their colour painted by the MATERIAL LIBRARY
// (matPixels at HD, linear-filtered with mipmaps so small renders stay clean, never a hand-rolled painter), with real
// metalness / roughness, clearcoat on enamel and paint, transparent glass and emissive lamps. Cached per recipe.
//   M.steel() M.machined() M.dark() M.gun() M.brass() M.copper() M.chrome() M.gold() M.hull() M.paint(c) M.enamel(c)
//   M.rubber() M.plastic(c) M.glass(c) M.lamp(c, k) M.ink() M.wood() M.bark() M.rock() M.stone() M.leaf(c) M.water()
//   M.snow() M.paper() M.fabric(c) M.leather() M.soil() M.sand()   ...   mat({ tex, color, metal, rough, ... })
import * as THREE from 'three';
import { matPixels } from '../../gfx/mat';
import '../../gfx/mat/blueprint';

const texes = new Map<string, THREE.Texture>();
/** a library material's colour map (sRGB, mipmapped, repeating) */
export function libTex(name: string, hd: 1 | 2 | 4 = 2): THREE.Texture | null {
  const k = name + '|' + hd; const hit = texes.get(k); if (hit) return hit;
  let p: ReturnType<typeof matPixels>;
  try { p = matPixels(name, hd); } catch { return null; }
  if (!p || !p.w) return null;
  const data = new Uint8Array(p.w * p.h * 4); data.set(p.data as ArrayLike<number>);
  const t = new THREE.DataTexture(data, p.w, p.h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; // V9 4.1: the texels show
  t.needsUpdate = true;
  texes.set(k, t); return t;
}
export interface MatOpts {
  tex?: string; hd?: 1 | 2 | 4; scale?: number | [number, number]; color?: number; metal?: number; rough?: number;
  emissive?: number; emissiveK?: number; clear?: number; clearRough?: number; opacity?: number; side?: THREE.Side; env?: number;
  sheen?: number; flat?: boolean; depthWrite?: boolean;
}
const mats = new Map<string, THREE.MeshStandardMaterial>();
/** a physically based material (MeshPhysical when it has a clearcoat or sheen) */
export function mat(o: MatOpts): THREE.MeshStandardMaterial {
  const key = JSON.stringify(o); const hit = mats.get(key); if (hit) return hit;
  let map: THREE.Texture | null = null;
  if (o.tex) {
    const base = libTex(o.tex, o.hd ?? 2);
    if (base) { map = base.clone(); const s = o.scale ?? 1; if (Array.isArray(s)) map.repeat.set(s[0], s[1]); else map.repeat.set(s, s); map.needsUpdate = true; }
  }
  const P = {
    map, color: new THREE.Color(o.color ?? 0xffffff), metalness: Math.min(0.55, (o.metal ?? 0) * 0.65), roughness: Math.max(0.45, o.rough ?? 0.5), // V9 4.1: flatter, less PBR
    emissive: new THREE.Color(o.emissive ?? 0x000000), emissiveIntensity: o.emissiveK ?? 1, envMapIntensity: o.env ?? 1,
    transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, flatShading: !!o.flat,
    depthWrite: o.depthWrite ?? (o.opacity ?? 1) >= 0.6,
  };
  const m = o.clear || o.sheen
    ? new THREE.MeshPhysicalMaterial({ ...P, clearcoat: (o.clear ?? 0) * 0.3, clearcoatRoughness: o.clearRough ?? 0.22, sheen: o.sheen ?? 0, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffffff) })
    : new THREE.MeshStandardMaterial(P);
  mats.set(key, m); return m;
}
// a few named finishes (s = texture repeats over a part's uv range)
export const M = {
  steel: (s = 1) => mat({ tex: 'metal_brushed', metal: 0.92, rough: 0.32, scale: s, env: 1.5 }),
  machined: (s = 1) => mat({ tex: 'metal_machined', metal: 0.95, rough: 0.26, scale: s, env: 1.5 }),
  dark: (s = 1) => mat({ tex: 'metal_dark', metal: 0.8, rough: 0.45, scale: s }),
  gun: (s = 1) => mat({ tex: 'metal_anodised_grey', metal: 0.75, rough: 0.4, scale: s }),
  iron: (s = 1) => mat({ tex: 'metal_grey', metal: 0.85, rough: 0.5, scale: s, color: 0x9a9890 }),
  rusty: (s = 1) => mat({ tex: 'metal_rusty', metal: 0.5, rough: 0.7, scale: s }),
  galv: (s = 1) => mat({ tex: 'steel_galvanised', metal: 0.85, rough: 0.38, scale: s }),
  anod: (c: 'blue' | 'red' | 'teal' | 'grey', s = 1) => mat({ tex: 'metal_anodised_' + c, metal: 0.75, rough: 0.34, scale: s }),
  brass: (_s = 1) => mat({ metal: 1, rough: 0.3, color: 0xf2c460, env: 1.6 }),
  brassD: (_s = 1) => mat({ metal: 1, rough: 0.4, color: 0xb88a40, env: 1.4 }),
  copper: (s = 1) => mat({ tex: 'q_pipe_copper', metal: 1, rough: 0.3, scale: s, color: 0xffd8c0, env: 1.5 }),
  chrome: () => mat({ color: 0xf2f4f6, metal: 1, rough: 0.1, env: 1.6 }),
  gold: () => mat({ color: 0xffc850, metal: 1, rough: 0.24, env: 1.6 }),
  foil: () => mat({ tex: 'foil_gold', metal: 1, rough: 0.3 }),
  hull: (s = 1) => mat({ tex: 'panel_hull_white', metal: 0.1, rough: 0.5, scale: s, clear: 0.3 }),
  /** painted metal: an enamel's chips over the tint, a lacquer coat */
  paint: (c: number, s = 1) => mat({ tex: 'enamel_white', color: c, metal: 0.15, rough: 0.42, scale: s, clear: 0.55 }),
  enamel: (c: number, s = 1) => mat({ tex: 'enamel_cream', color: c, metal: 0.05, rough: 0.35, scale: s, clear: 0.8, clearRough: 0.15 }),
  plastic: (c: number) => mat({ tex: 'plastic_white', color: c, metal: 0, rough: 0.45, clear: 0.25 }),
  rubber: (s = 1) => mat({ tex: 'rubber_seal', metal: 0, rough: 0.88, scale: s }),
  rubberB: () => mat({ tex: 'rubber_black', metal: 0, rough: 0.85 }),
  glass: (c = 0xa8d8ff, op = 0.32) => mat({ color: c, metal: 0.1, rough: 0.04, opacity: op, env: 2.2, clear: 1, clearRough: 0.04 }),
  lens: (c = 0x2a5a78) => mat({ color: c, metal: 0.4, rough: 0.06, env: 2, clear: 1, clearRough: 0.03 }),
  lamp: (c: number, k = 2.4) => mat({ color: c, metal: 0, rough: 0.25, emissive: c, emissiveK: k }),
  ink: () => mat({ color: 0x0c0d10, metal: 0.2, rough: 0.7 }),
  hole: () => mat({ color: 0x050506, metal: 0, rough: 1 }),
  wood: (s = 1) => mat({ tex: 'wood_light', metal: 0, rough: 0.7, scale: s }),
  woodD: (s = 1) => mat({ tex: 'wood_dark', metal: 0, rough: 0.7, scale: s }),
  crate: (s = 1) => mat({ tex: 'wood_crate', metal: 0, rough: 0.75, scale: s }),
  bark: (s = 1) => mat({ tex: 'q_bark', metal: 0, rough: 0.9, scale: s }),
  rock: (s = 1, c = 0xffffff) => mat({ tex: 'q_rock', metal: 0, rough: 0.85, scale: s, color: c }),
  rockD: (s = 1) => mat({ tex: 'q_rock_dark', metal: 0, rough: 0.85, scale: s }),
  stone: (s = 1) => mat({ tex: 'stone_rough', metal: 0, rough: 0.9, scale: s }),
  soil: (s = 1) => mat({ tex: 'soil', metal: 0, rough: 0.95, scale: s }),
  sand: (s = 1) => mat({ tex: 'sand', metal: 0, rough: 0.95, scale: s }),
  gravel: (s = 1) => mat({ tex: 'gravel', metal: 0, rough: 0.95, scale: s }),
  leaf: (c = 0xffffff, s = 1) => mat({ tex: 'q_leaf_oak', color: c, metal: 0, rough: 0.6, scale: s, sheen: 0.4 }),
  pine: (c = 0xffffff, s = 1) => mat({ tex: 'q_leaf_pine', color: c, metal: 0, rough: 0.65, scale: s }),
  water: (c = 0x3a8ec8) => mat({ color: c, metal: 0.1, rough: 0.05, opacity: 0.86, env: 1.8, clear: 1, clearRough: 0.05 }),
  foam: () => mat({ color: 0xeef6fa, metal: 0, rough: 0.5 }),
  snow: () => mat({ color: 0xf4f7fa, metal: 0, rough: 0.55, sheen: 0.6 }),
  paper: (s = 1) => mat({ tex: 'paper', metal: 0, rough: 0.8, scale: s }),
  blueprint: (s = 1) => mat({ tex: 'paper_blueprint', metal: 0, rough: 0.75, scale: s }),
  fabric: (c: number, s = 1) => mat({ tex: 'fabric_grey', color: c, metal: 0, rough: 0.9, scale: s, sheen: 0.5 }),
  leather: (s = 1) => mat({ tex: 'leather_brown', metal: 0, rough: 0.6, scale: s }),
  carbon: (s = 1) => mat({ tex: 'carbon_composite', metal: 0.3, rough: 0.35, scale: s, clear: 0.6 }),
  ceramic: (c = 0xf2eee6) => mat({ color: c, metal: 0, rough: 0.3, clear: 0.6 }),
  flesh: (c: number) => mat({ color: c, metal: 0, rough: 0.45, clear: 0.35, sheen: 0.3 }),
  matte: (c: number, rough = 0.6, metal = 0) => mat({ color: c, metal, rough }),
};
