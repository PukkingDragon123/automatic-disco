// CYBORG WORKERS ON STANDARD MODELS: a fitted creature (Design.fit: catalog parts and the neural implant) built from the
// creature standard wears the Blender-modelled machinery (cyber/parts.ts fitParts: every part's nodes wrapped onto,
// mounted on or hung from the creature's own re-posed hide, placed by its named sockets and skinned to its skeleton;
// a cut limb hidden from the cut down; a splice's graft seams stapled). The parts are appended to the model's geometry
// and their atlases packed on a page beside the creature's map (one draw, one map). The procedural kit (cyber/mount.ts
// growCyber) stays with the procedural bodies.
import * as THREE from 'three';
import type { Design } from '../../design';
import type { Rig, V3 } from '../../morph';
import { fitParts } from '../../cyber/parts';
import type { SocketName } from './types';
import { creatureTexture } from './paint';

type Baked = { geo: THREE.BufferGeometry; tex: THREE.DataTexture };

/** append a fitted design's machinery (and a splice's seam staples) to its baked standard model (returned as is when
 *  there is nothing to fit) */
export function fitCyber(d: Design, rig: Rig, rest: V3[], sockets: Partial<Record<SocketName, { bone: number; at: V3 }>>, b: Baked, REG: Uint8Array): Baked {
  const g = b.geo;
  if (!g.index) return b;
  const r = fitParts({
    d, rig, rest, sockets, REG, IDX: g.index.array,
    P: g.attributes.position.array as Float32Array, N: g.attributes.normal.array as Float32Array,
    SI: g.attributes.skinIndex.array as Uint16Array, SW: g.attributes.skinWeight.array as Float32Array,
    SCAR: (g.attributes.scar?.array as Float32Array | undefined) ?? null,
  });
  if (!r) return b;
  // a cut limb: its triangles go (the stump's cuff and cup close the cut)
  if (r.hide) {
    const I = g.index.array, H = r.hide, keep: number[] = [];
    for (let t = 0; t < I.length; t += 3) if (!H[I[t]] && !H[I[t + 1]] && !H[I[t + 2]]) keep.push(I[t], I[t + 1], I[t + 2]);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
  }
  return r.geo && r.tex ? append(b, { geo: r.geo, tex: r.tex }) : b;
}

/** the creature's geometry and map with the machinery's beside them (the atlas: creature left, machinery right) */
function append(b: Baked, c: Baked): Baked {
  const g0 = b.geo, g1 = c.geo, i0 = b.tex.image as { data: Uint8Array; width: number; height: number }, i1 = c.tex.image as { data: Uint8Array; width: number; height: number };
  const w0 = i0.width, h0 = i0.height, w1 = i1.width, h1 = i1.height, aw = w0 + w1, ah = Math.max(h0, h1);
  const data = new Uint8Array(aw * ah * 4);
  for (let y = 0; y < h0; y++) data.set(i0.data.subarray(y * w0 * 4, (y + 1) * w0 * 4), y * aw * 4);
  for (let y = 0; y < h1; y++) data.set(i1.data.subarray(y * w1 * 4, (y + 1) * w1 * 4), (y * aw + w0) * 4);
  const n0 = g0.attributes.position.count, n1 = g1.attributes.position.count, n = n0 + n1;
  const cat = (k: string, size: number, T: Float32ArrayConstructor | Uint16ArrayConstructor) => {
    const o = new T(n * size), a = g0.attributes[k]?.array as ArrayLike<number> | undefined, c2 = g1.attributes[k]?.array as ArrayLike<number> | undefined;
    if (a) o.set(a); if (c2) o.set(c2, n0 * size);
    return o;
  };
  const UV = cat('uv', 2, Float32Array) as Float32Array;
  for (let v = 0; v < n0; v++) { UV[v * 2] *= w0 / aw; UV[v * 2 + 1] *= h0 / ah; }
  for (let v = n0; v < n; v++) { UV[v * 2] = (w0 + UV[v * 2] * w1) / aw; UV[v * 2 + 1] *= h1 / ah; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(cat('position', 3, Float32Array), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(cat('normal', 3, Float32Array), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(cat('skinIndex', 4, Uint16Array), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(cat('skinWeight', 4, Float32Array), 4));
  if (g0.attributes.scar) g.setAttribute('scar', new THREE.BufferAttribute(cat('scar', 1, Float32Array), 1));
  const m0 = g0.morphAttributes.position?.[0];
  if (m0) { const F = new Float32Array(n * 3); F.set(m0.array as Float32Array); g.morphAttributes.position = [new THREE.BufferAttribute(F, 3)]; g.morphTargetsRelative = true; }
  const I0 = g0.index!.array, I1 = g1.index!.array, I = new Uint32Array(I0.length + I1.length);
  I.set(I0); for (let k = 0; k < I1.length; k++) I[I0.length + k] = I1[k] + n0;
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeBoundingSphere();
  if (g.boundingSphere) g.boundingSphere.radius *= 1.6;
  b.tex.dispose(); c.tex.dispose(); g0.dispose(); g1.dispose();
  return { geo: g, tex: creatureTexture(data, aw, ah) };
}
