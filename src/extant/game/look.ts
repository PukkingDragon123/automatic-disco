// EXTANT's look on the shared renderer (DESIGN.md 1): ODDWORLD's look. Post outlines whatever writes a G-buffer flag
// >= 0.25 and gbuf() snaps colour maps to nearest texels unless a texture says userData.smooth. Every opaque EXTANT
// material is drawn inked (flag 1) with texel-crisp maps, as ODDWORLD draws its world; see-through effects (rings,
// markers, glass) stay uninked (flag 0) and water keeps its own flag (16). The old names (inkless, noInk,
// keepInkless) are kept so every call site moved over at once: they now apply this look.
import * as THREE from 'three';
import { gbuf } from '../../gfx/gbuf';

const KEYS = ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap'] as const;
/** ODDWORLD's look: texel-crisp maps and ink (false restores the rejected smooth, inkless look) */
export const ODD_LOOK = true;
export function smoothTex(t: THREE.Texture | null | undefined) {
  if (ODD_LOOK) return; // the world's maps stay texel-crisp (gbuf snaps them)
  if (!t || !t.isTexture || t.userData.smooth || t.userData.pixel) return; // pixel skins stay texel-crisp
  t.userData.smooth = true;
  t.magFilter = THREE.LinearFilter;
  const hasMips = t.generateMipmaps || (t.mipmaps && t.mipmaps.length > 1);
  t.minFilter = hasMips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.anisotropy = 4;
  if (t.version > 0 || t.image) t.needsUpdate = true;
}
/** a material in EXTANT's look: inked when opaque (ODD_LOOK), else uninked; water keeps its own flag (16) */
export function inkless<T extends THREE.Material>(m: T, flag = 0): T {
  if (ODD_LOOK && flag === 0 && !m.transparent && m.opacity >= 1) flag = 1;
  const r = m as unknown as Record<string, THREE.Texture | null>;
  for (const k of KEYS) smoothTex(r[k]);
  const a = m as unknown as { __gbFlag?: { value: number } };
  if (a.__gbFlag) { if (a.__gbFlag.value !== flag) a.__gbFlag.value = flag; return m; }
  return gbuf(m, flag);
}
export function noInk(root: THREE.Object3D) {
  root.traverse((o) => {
    const mm = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mm) return;
    for (const m of Array.isArray(mm) ? mm : [mm]) {
      const s = m as THREE.ShaderMaterial;
      if ((m as THREE.RawShaderMaterial).isRawShaderMaterial || s.glslVersion === THREE.GLSL3) continue;
      if (s.isShaderMaterial && /gNormal/.test(s.fragmentShader)) continue;
      if ((m as unknown as { __exFlag?: number }).__exFlag !== undefined) { inkless(m, (m as unknown as { __exFlag: number }).__exFlag); continue; }
      inkless(m, 0);
    }
  });
}
/** keep a scene inkless: wrap whatever is added to it at once, and sweep it now and then (Post sweeps every 30
 *  frames; this runs before it, so nothing new is outlined for more than a frame) */
export function keepInkless(scene: THREE.Scene) {
  scene.addEventListener('childadded', (e) => noInk((e as unknown as { child: THREE.Object3D }).child));
  let n = 0;
  return () => { if (n++ % 20 === 0) noInk(scene); };
}
