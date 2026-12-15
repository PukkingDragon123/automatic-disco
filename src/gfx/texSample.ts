// How the loaded models' pixel-art atlases are sampled (the v9 GLBs, the hub props and tools, the lowpix models):
// nearest where a texel covers a pixel or more, so they stay crisp up close, and mipmapped with anisotropy where many
// texels fall in one pixel, so a refinery or a smelter seen across the map does not sparkle or crawl as the view moves.
// three sets no anisotropy on a texture magnified with NearestFilter, so it is set on the texture object here, right
// after each upload (Texture.onUpdate, while the texture is still bound), for the game's renderer only.
import * as THREE from 'three';

/** the most anisotropy asked for (and never more than the device gives) */
const ANISO = 8;
let R: THREE.WebGLRenderer | null = null, ext: EXT_texture_filter_anisotropic | null = null, level = 1;
const hooked = new WeakSet<THREE.Texture>();

/** the engine hands over its renderer once (app/engine.ts) */
export function texSampleInit(renderer: THREE.WebGLRenderer) {
  R = renderer;
  ext = renderer.extensions.has('EXT_texture_filter_anisotropic') ? renderer.extensions.get('EXT_texture_filter_anisotropic') as EXT_texture_filter_anisotropic : null;
  level = Math.min(ANISO, renderer.capabilities.getMaxAnisotropy());
}

function anisotropy(t: THREE.Texture) {
  if (!R || !ext || level <= 1) return;
  const gl = R.getContext(), tex = (R.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture;
  // (an upload by another renderer, a UI card's: its own context, not ours)
  if (!tex || gl.getParameter(gl.TEXTURE_BINDING_2D) !== tex) return;
  gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, level);
}

/** a model atlas: crisp up close, smooth and steady far off */
export function pixelArtSampling(t: THREE.Texture | null | undefined) {
  if (!t) return;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true;
  if (!hooked.has(t)) {
    hooked.add(t);
    const prev = t.onUpdate;
    t.onUpdate = prev ? (x: THREE.Texture) => { prev.call(x, x); anisotropy(x); } : anisotropy;
  }
  t.needsUpdate = true;
}
