// ICONS · CYCLES EXPORT (tools/icons/export.mjs opens /src/ui/icons8/r3dexp.html). Every icon subject that has a model in
// the game (subjects.ts: items, cyber parts, pod tools, HUD objects, machines; and the pickable deco kinds) is handed to
// Blender as a .glb: posed (its icon yaw baked in), the game's own materials turned into plain glTF PBR ones (the
// factory's texture-array machine material split into one textured material per layer, shader materials read through
// their uColor / uMap uniforms), helpers (lines, points, sprites, lights) dropped, instances expanded.
//   window.__subs -> [{ key, pose }]          window.__exp(i) -> base64 .glb | ''          document.title 'r3dexp ready n'
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { loadGlb } from '../../models/glb';
import { iconSubjects, type IconSub } from './subjects';
import { machineTexture, L as LAYERS } from '../../factory/tex';
import { PICKABLE, iconKey } from '../../deco/kinds';
import { lpGeometry, lpMaterial } from '../../deco/lp/index';
import { loadPh } from '../../deco/ph';
import { decoAtlas } from '../../deco/atlas';

const P = new URLSearchParams(location.search);
const only = P.get('only')?.split(',');
type AnyMat = THREE.Material & { color?: THREE.Color; map?: THREE.Texture | null; emissive?: THREE.Color; emissiveIntensity?: number; emissiveMap?: THREE.Texture | null; vertexColors?: boolean; roughness?: number; metalness?: number; uniforms?: Record<string, { value: unknown }> };

// ------------------------------------------------------------------ the machine texture array, one canvas per layer
const layerTex = new Map<number, THREE.Texture>();
function layerTexture(k: number): THREE.Texture {
  let t = layerTex.get(k); if (t) return t;
  const arr = machineTexture(), S = arr.image.width, d = arr.image.data as Uint8Array;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d')!, im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const s = k * S * S * 4 + ((S - 1 - y) * S + x) * 4, o = (y * S + x) * 4;
    im.data[o] = d[s]; im.data[o + 1] = d[s + 1]; im.data[o + 2] = d[s + 2]; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; layerTex.set(k, t);
  return t;
}
/** a texture-array machine mesh as one mesh per layer, each with its layer's picture */
function splitLayers(m: THREE.Mesh, src: AnyMat): THREE.Object3D {
  const g0 = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, al = g0.getAttribute('aLayer');
  const pos = g0.getAttribute('position'), nor = g0.getAttribute('normal'), uv = g0.getAttribute('uv'), col = g0.getAttribute('color');
  const by = new Map<number, number[]>();
  for (let t = 0; t < pos.count / 3; t++) { const k = Math.round(al.getX(t * 3)); let a = by.get(k); if (!a) by.set(k, (a = [])); a.push(t); }
  const grp = new THREE.Group(); grp.name = m.name; grp.position.copy(m.position); grp.quaternion.copy(m.quaternion); grp.scale.copy(m.scale);
  for (const [k, tris] of by) {
    const n = tris.length * 3, P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3), U2 = new Float32Array(n * 2), C3 = col ? new Float32Array(n * 3) : null;
    const s = k > LAYERS.LABEL0 - 0.5 ? 1 : 0.5;
    tris.forEach((t, i) => { for (let v = 0; v < 3; v++) { const a = t * 3 + v, b = i * 3 + v;
      P3.set([pos.getX(a), pos.getY(a), pos.getZ(a)], b * 3); if (nor) N3.set([nor.getX(a), nor.getY(a), nor.getZ(a)], b * 3);
      if (uv) U2.set([uv.getX(a) * s, uv.getY(a) * s], b * 2); if (C3 && col) C3.set([col.getX(a), col.getY(a), col.getZ(a)], b * 3); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P3, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U2, 2));
    if (C3) g.setAttribute('color', new THREE.BufferAttribute(C3, 3));
    grp.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: layerTexture(k), color: src.color ?? 0xffffff, vertexColors: !!C3, roughness: 0.75, metalness: 0 })));
  }
  return grp;
}
// ------------------------------------------------------------------ the deco atlas (aAtlas = u0, v0, du, dv per vertex)
const pix = new Map<THREE.Texture, { d: Uint8ClampedArray; w: number; h: number }>();
function pixels(t: THREE.Texture) {
  let p = pix.get(t); if (p) return p;
  const im = t.image as { data?: ArrayLike<number>; width: number; height: number } & CanvasImageSource;
  if (im.data) p = { d: new Uint8ClampedArray(im.data as ArrayLike<number>), w: im.width, h: im.height };
  else { const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d')!; g.drawImage(im, 0, 0); p = { d: g.getImageData(0, 0, im.width, im.height).data, w: im.width, h: im.height }; }
  pix.set(t, p); return p;
}
const crops = new Map<string, THREE.Texture>();
/** one rect of the atlas as its own texture, sampled exactly as the deco shader does */
function crop(map: THREE.Texture, r: number[], size: number, clamp: boolean): THREE.Texture {
  const key = map.uuid + r.map((v) => v.toFixed(5)).join(',') + clamp; let t = crops.get(key); if (t) return t;
  const A = pixels(map), w = Math.max(1, Math.round(r[2] * size)), h = Math.max(1, Math.round(r[3] * size));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d')!, im = g.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const fu = (i + 0.5) / w, fv = (j + 0.5) / h;
    const au = r[0] + fu * r[2], av = clamp ? r[1] + fv * r[3] : r[1] + (1 - fv) * r[3];
    const x = Math.min(A.w - 1, Math.floor(au * A.w)), y = Math.min(A.h - 1, Math.floor((map.flipY ? 1 - av : av) * A.h));
    const s = (y * A.w + x) * 4, o = ((h - 1 - j) * w + i) * 4;
    im.data[o] = A.d[s]; im.data[o + 1] = A.d[s + 1]; im.data[o + 2] = A.d[s + 2]; im.data[o + 3] = A.d[s + 3];
  }
  g.putImageData(im, 0, 0);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; crops.set(key, t);
  return t;
}
function splitAtlas(m: THREE.Mesh, src: AnyMat): THREE.Object3D {
  const g0 = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, aa = g0.getAttribute('aAtlas');
  const pos = g0.getAttribute('position'), nor = g0.getAttribute('normal'), uv = g0.getAttribute('uv'), col = g0.getAttribute('color');
  const size = (src as unknown as { userData: { atlasSize?: number } }).userData.atlasSize ?? (src.map?.image as { width: number } | undefined)?.width ?? 1024;
  const clamp = (src.alphaTest ?? 0) > 0;
  const by = new Map<string, number[]>();
  for (let t = 0; t < pos.count / 3; t++) { const k = [0, 1, 2, 3].map((c) => aa.getComponent(t * 3, c).toFixed(5)).join(','); let a = by.get(k); if (!a) by.set(k, (a = [])); a.push(t); }
  const grp = new THREE.Group();
  for (const [k, tris] of by) {
    const r = k.split(',').map(Number), n = tris.length * 3;
    const g = new THREE.BufferGeometry(), P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3), U2 = new Float32Array(n * 2), C3 = col ? new Float32Array(n * 3) : null;
    tris.forEach((t, i) => { for (let v = 0; v < 3; v++) { const a = t * 3 + v, b = i * 3 + v;
      P3.set([pos.getX(a), pos.getY(a), pos.getZ(a)], b * 3); if (nor) N3.set([nor.getX(a), nor.getY(a), nor.getZ(a)], b * 3);
      if (uv) U2.set([uv.getX(a), uv.getY(a)], b * 2); if (C3 && col) C3.set([col.getX(a), col.getY(a), col.getZ(a)], b * 3); } });
    g.setAttribute('position', new THREE.BufferAttribute(P3, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U2, 2));
    if (C3) g.setAttribute('color', new THREE.BufferAttribute(C3, 3));
    grp.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: src.map ? crop(src.map, r, size, clamp) : null, vertexColors: !!C3, roughness: 0.8, metalness: 0 })));
  }
  return grp;
}
/** any game material as a plain glTF one */
function std(src: AnyMat): THREE.Material {
  const u = src.uniforms;
  let col = new THREE.Color(1, 1, 1), map: THREE.Texture | null = null, em = new THREE.Color(0), emap: THREE.Texture | null = null;
  if (u && u.uColor) { const v = u.uColor.value as THREE.Vector3 | THREE.Color; col = (v as THREE.Color).isColor ? (v as THREE.Color).clone() : new THREE.Color((v as THREE.Vector3).x, (v as THREE.Vector3).y, (v as THREE.Vector3).z); map = (u.uMap?.value as THREE.Texture) ?? null; }
  else { if (src.color) col = src.color.clone(); map = src.map ?? null; if (src.emissive && (src.emissiveIntensity ?? 1) > 0) { em = src.emissive.clone().multiplyScalar(Math.min(1, src.emissiveIntensity ?? 1)); emap = src.emissiveMap ?? null; } }
  return new THREE.MeshStandardMaterial({
    color: col, map, vertexColors: !!src.vertexColors, emissive: em, emissiveMap: emap, roughness: src.roughness ?? 0.8, metalness: src.metalness ?? 0,
    transparent: src.transparent && src.opacity < 0.98, opacity: src.opacity, alphaTest: src.alphaTest || (map && src.transparent ? 0.4 : 0), side: THREE.DoubleSide, name: src.name,
  });
}
/** the model as plain meshes (instances expanded, helpers gone, every material plain) */
function plain(root: THREE.Object3D): THREE.Object3D {
  root.updateMatrixWorld(true);
  const out = new THREE.Group();
  root.traverseVisible((n) => {
    const m = n as THREE.Mesh; if (!m.isMesh || (n as THREE.SkinnedMesh).isSkinnedMesh) return;
    const mats = (Array.isArray(m.material) ? m.material : [m.material]) as AnyMat[];
    const conv = (mesh: THREE.Mesh, world: THREE.Matrix4) => {
      let o: THREE.Object3D;
      if (mesh.geometry.getAttribute('aLayer') && mats[0].onBeforeCompile) o = splitLayers(new THREE.Mesh(mesh.geometry), mats[0]);
      else if (mesh.geometry.getAttribute('aAtlas')) o = splitAtlas(new THREE.Mesh(mesh.geometry), mats[0]);
      else { const mm = new THREE.Mesh(mesh.geometry, Array.isArray(mesh.material) ? (mesh.material as AnyMat[]).map(std) : std(mesh.material as AnyMat)); o = mm; }
      const w = new THREE.Group(); w.matrixAutoUpdate = false; w.matrix.copy(world); w.add(o); out.add(w);
      o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1);
    };
    const im = n as THREE.InstancedMesh;
    if (im.isInstancedMesh) { const t = new THREE.Matrix4(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, t); conv(im, m.matrixWorld.clone().multiply(t)); } }
    else conv(m, m.matrixWorld.clone());
  });
  // matrixAutoUpdate false nodes keep their matrices: decompose so the exporter writes them
  for (const c of out.children) { c.matrix.decompose(c.position, c.quaternion, c.scale); c.matrixAutoUpdate = true; }
  return out;
}

type Sub = IconSub & { deco?: string };
const subs: Sub[] = [...iconSubjects(only)];
const seen = new Set<string>();
for (const k of PICKABLE) { const key = iconKey(k); if (seen.has(key) || (only && !only.some((o) => key.startsWith(o)))) continue; seen.add(key); subs.push({ key, kind: 'model', deco: k }); }
const models: (THREE.Object3D | null)[] = [];

async function build(s: Sub): Promise<THREE.Object3D | null> {
  if (s.deco) {
    const g = s.deco.startsWith('lp:') ? lpGeometry(s.deco.slice(3)) : await loadPh(s.deco.slice(3));
    return g ? new THREE.Mesh(g, s.deco.startsWith('lp:') ? lpMaterial() : decoAtlas().material) : null;
  }
  if (s.kind !== 'model' || !s.build) return null;
  return s.build();
}
async function main() {
  await Promise.all(subs.filter((s) => s.glb).map((s) => loadGlb(s.glb!)));
  // machines fetch their .glb models on first build: build once, wait, build again
  const mach = subs.filter((s) => s.key.startsWith('machine:'));
  if (mach.length) { for (const s of mach) try { s.build!(); } catch { /* retried */ } await new Promise((r) => setTimeout(r, Number(P.get('wait') ?? 12000))); }
  for (const s of subs) {
    let root: THREE.Object3D | null = null;
    try { root = await build(s); } catch (e) { console.warn('r3dexp build', s.key, e); }
    if (!root) { models.push(null); continue; }
    const pose = s.pose ?? (root.userData.iconPose as { yaw: number; pitch: number } | undefined) ?? { yaw: 0.62, pitch: 0.5 };
    if (s.deco) Object.assign(pose, { yaw: 0.62, pitch: 0.5 });
    s.pose = { yaw: pose.yaw ?? 0.62, pitch: pose.pitch ?? 0.5 };
    const piv = new THREE.Group(); piv.rotation.y = s.pose.yaw; piv.add(root);
    try { models.push(plain(piv)); } catch (e) { console.warn('r3dexp plain', s.key, e); models.push(null); }
  }
  (window as unknown as { __subs: unknown }).__subs = subs.map((s, i) => ({ key: s.key, pose: s.pose ?? null, ok: !!models[i] }));
  (window as unknown as { __exp: unknown }).__exp = async (i: number) => {
    const m = models[i]; if (!m) return '';
    const buf = await new GLTFExporter().parseAsync(m, { binary: true, maxTextureSize: 2048, onlyVisible: true }) as ArrayBuffer;
    const u = new Uint8Array(buf); let s = '';
    for (let o = 0; o < u.length; o += 0x8000) s += String.fromCharCode(...u.subarray(o, o + 0x8000));
    return btoa(s);
  };
  document.title = 'r3dexp ready ' + subs.length;
}
void main();
