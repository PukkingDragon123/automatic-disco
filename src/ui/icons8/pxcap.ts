// PIXEL ICONS · UNDERPAINT CAPTURE (tools/icons/capture.sh opens /src/ui/icons8/pxcap.html). Every icon subject (item,
// cyber part, pod tool, machine, HUD object) is shot once, orthographic, 64 x 64, into two sheets on one canvas:
//   top half    ALBEDO: the model's own colours and textures, unlit, nearest-filtered (magenta = empty)
//   bottom half R = Lambert shade from the top-left light (flat facets), G = view depth (0 near), B = flags (255: a 2D
//               picture underpaint with no shade; 128: emissive)
// window.__px = [{ key, kind }] in cell order. tools/icons/make.py quantizes these to the palette ramps and draws the
// 32 x 32 sprites by rule; the render is only ever an underpaint.
import * as THREE from 'three';
import { ITEM_IDS, itemIcon, setItemPicture } from '../../factory/items';
import { registerGeoItems } from '../../world/geo/items';
import { registerCyberLine } from '../../factory/v9';
import { itemModel } from './items';
import { iconModel } from './index';
import { buildToolModel, TOOL_MODEL_IDS } from '../../tools/models';
import { FDEFS } from '../../factory/defs';
import { liveModel } from '../build/vignette';
import { FORMS } from '../../world/resources3d/forms';
import { cloneGlb, glbInfo, loadGlb } from '../../models/glb';

const CELL = 64, COLS = 32;
type Sub = { glb?: string; key: string; kind: 'model' | 'image'; build?: () => THREE.Object3D | null; url?: string; pose?: { yaw: number; pitch: number } };
const P = new URLSearchParams(location.search);
const only = P.get('only')?.split(',');

const HUD = ['pick', 'wrench', 'flask', 'meal', 'crate', 'medkit', 'gear', 'bolt', 'coins', 'gift', 'helix', 'scroll', 'core', 'drone', 'lock', 'compass', 'dish', 'film', 'badge', 'stores'];

function subjects(): Sub[] {
  try { registerGeoItems(); } catch { /* already */ }
  try { registerCyberLine(); } catch { /* already */ }
  const out: Sub[] = [];
  setItemPicture(null);
  for (const id of ITEM_IDS) {
    if (FORMS[id]) out.push({ key: 'item:' + id, kind: 'model', build: () => itemModel(id) });
    else if (glbInfo(id)) out.push({ key: 'item:' + id, kind: 'model', glb: id, build: () => { const g = cloneGlb(id); const t = g?.getObjectByName('tool'); if (g && t) { const w = new THREE.Group(); t.updateWorldMatrix(true, true); const c = t.clone(); c.applyMatrix4(t.parent!.matrixWorld); w.add(c); return w; } return g; }, pose: { yaw: 0.9, pitch: 0.45 } });
    else out.push({ key: 'item:' + id, kind: 'image', url: itemIcon(id, 64) });
  }
  for (const id of TOOL_MODEL_IDS) out.push({ key: 'tool:' + id, kind: 'model', build: () => buildToolModel(id, { lod: 'icon', level: 2 }) as THREE.Object3D | null, pose: { yaw: 0.5, pitch: 0.35 } });
  for (const n of HUD) out.push({ key: 'hud:' + n, kind: 'model', build: () => iconModel(n) });
  for (const k of Object.keys(FDEFS)) out.push({ key: 'machine:' + k, kind: 'model', build: () => liveModel(k as never).root, pose: { yaw: -0.67, pitch: 0.5 } });
  return only ? out.filter((s) => only.some((o) => s.key.startsWith(o))) : out;
}

// ------------------------------------------------------------------ the three passes
const R = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
R.setPixelRatio(1); R.setSize(CELL, CELL); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100), piv = new THREE.Group();
scene.add(piv, cam);
const sun = new THREE.DirectionalLight(0xffffff, 1); sun.position.set(-0.55, 0.7, 0.45); cam.add(sun, sun.target); sun.target.position.set(0, 0, -1);
const shadeM = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, side: THREE.DoubleSide });
const depthM = new THREE.ShaderMaterial({
  uniforms: { uN: { value: 0 }, uF: { value: 1 } }, side: THREE.DoubleSide,
  vertexShader: '#include <common>\n#include <skinning_pars_vertex>\nvarying float vZ; void main(){\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvec4 p = vec4(transformed,1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\nvec4 mv = modelViewMatrix * p; vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform float uN; uniform float uF; varying float vZ; void main(){ gl_FragColor = vec4(0.0, clamp((vZ-uN)/(uF-uN),0.0,1.0), 0.0, 1.0); }',
});
const texCache = new Map<string, THREE.Texture>();
function nearest(t: THREE.Texture | null | undefined): THREE.Texture | null {
  if (!t) return null; let c = texCache.get(t.uuid);
  if (!c) { c = t.clone(); c.magFilter = THREE.NearestFilter; c.minFilter = THREE.NearestFilter; c.generateMipmaps = false; c.needsUpdate = true; texCache.set(t.uuid, c); }
  return c;
}
type AnyMat = THREE.Material & { color?: THREE.Color; map?: THREE.Texture | null; emissive?: THREE.Color; emissiveIntensity?: number; emissiveMap?: THREE.Texture | null; vertexColors?: boolean; uniforms?: Record<string, { value: unknown }> };
/** an unlit albedo stand-in (and whether the source glows) */
function albedo(src: AnyMat): [THREE.Material, boolean] {
  // a material with its own shader hooks (the factory's texture-array machine material) is kept: it is shot under a
  // flat ambient light of pi, where Lambert gives back its albedo
  if (src.onBeforeCompile && src.onBeforeCompile.toString().length > 40) return [src, false];
  const u = src.uniforms; let col = new THREE.Color(1, 1, 1), map: THREE.Texture | null = null, glow = false;
  if (u && u.uColor) { const v = u.uColor.value as THREE.Vector3; col.setRGB(v.x, v.y, v.z); map = (u.uMap?.value as THREE.Texture) ?? null; const e = u.uEmissive?.value as THREE.Vector3 | undefined; if (e && e.x + e.y + e.z > 0.4) { glow = true; col = new THREE.Color(e.x, e.y, e.z); } }
  else {
    if (src.color) col.copy(src.color); map = src.map ?? null;
    const e = src.emissive, k = src.emissiveIntensity ?? 1;
    if (e && (e.r + e.g + e.b) * k > 0.6) { glow = true; if (!map) col.copy(e); }
  }
  const m = new THREE.MeshBasicMaterial({ color: col, map: nearest(map), vertexColors: !!src.vertexColors, side: THREE.DoubleSide, transparent: false, alphaTest: 0.4 });
  return [m, glow];
}
const glowM = new THREE.MeshBasicMaterial({ color: 0xff0080, side: THREE.DoubleSide });
const amb = new THREE.AmbientLight(0xffffff, Number(P.get('amb') ?? Math.PI)); amb.visible = false; scene.add(amb);

function fit(root: THREE.Object3D, pose: { yaw: number; pitch: number }) {
  piv.rotation.set(0, pose.yaw, 0); piv.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), r = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
  cam.position.set(c.x, c.y + Math.sin(pose.pitch) * r * 4, c.z + Math.cos(pose.pitch) * r * 4); cam.lookAt(c); cam.updateMatrixWorld(true);
  const inv = cam.matrixWorldInverse, v = new THREE.Vector3();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  root.traverseVisible((n) => {
    const m = n as THREE.Mesh; if (!m.isMesh || n.userData.noFit) return;
    const pos = m.geometry.getAttribute('position'); if (!pos) return;
    const st = Math.max(1, Math.floor(pos.count / 5000)), mw = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    for (let i = 0; i < pos.count; i += st) { v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(mw); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, -v.z); z1 = Math.max(z1, -v.z); }
  });
  if (!isFinite(x0)) return false;
  const h = Math.max(x1 - x0, y1 - y0) / 2 / (58 / 64), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  cam.left = cx - h; cam.right = cx + h; cam.top = cy + h; cam.bottom = cy - h; cam.near = Math.max(0.001, z0 - 0.01); cam.far = z1 + 0.01; cam.updateProjectionMatrix();
  depthM.uniforms.uN.value = z0; depthM.uniforms.uF.value = z1;
  return true;
}
function grab(): Uint8Array { const gl = R.getContext(), px = new Uint8Array(CELL * CELL * 4); gl.readPixels(0, 0, CELL, CELL, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; }
function put(ctx: CanvasRenderingContext2D, px: Uint8Array, x: number, y: number, key: boolean) {
  const img = ctx.createImageData(CELL, CELL);
  for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
    const s = ((CELL - 1 - j) * CELL + i) * 4, d = (j * CELL + i) * 4, a = px[s + 3] > 127;
    if (key && !a) { img.data[d] = 255; img.data[d + 1] = 0; img.data[d + 2] = 255; } else { img.data[d] = px[s]; img.data[d + 1] = px[s + 1]; img.data[d + 2] = px[s + 2]; }
    img.data[d + 3] = 255;
  }
  ctx.putImageData(img, x, y);
}
function shootModel(root: THREE.Object3D, pose: { yaw: number; pitch: number }): [Uint8Array, Uint8Array] | null {
  piv.add(root);
  root.traverse((n) => { const l = n as THREE.Light; if (l.isLight) l.visible = false; const o = n as THREE.LineSegments; if (o.isLineSegments || (n as THREE.Points).isPoints || (n as THREE.Sprite).isSprite) n.visible = false; });
  if (!fit(root, pose)) { piv.remove(root); return null; }
  const meshes: THREE.Mesh[] = []; root.traverseVisible((n) => { if ((n as THREE.Mesh).isMesh) meshes.push(n as THREE.Mesh); });
  const orig = meshes.map((m) => m.material), alb = meshes.map((m) => (Array.isArray(m.material) ? m.material.map((x) => albedo(x as AnyMat)) : [albedo(m.material as AnyMat)]));
  R.setClearColor(0x000000, 0);
  meshes.forEach((m, i) => { m.material = Array.isArray(orig[i]) ? alb[i].map((a) => a[0]) : alb[i][0][0]; }); sun.visible = false; amb.visible = true; R.clear(); R.render(scene, cam); const A = grab(); sun.visible = true; amb.visible = false;
  meshes.forEach((m, i) => { m.material = Array.isArray(orig[i]) ? alb[i].map(() => shadeM) : shadeM; }); R.clear(); R.render(scene, cam); const S = grab();
  meshes.forEach((m, i) => { m.material = Array.isArray(orig[i]) ? alb[i].map(() => depthM) : depthM; }); R.clear(); R.render(scene, cam); const D = grab();
  meshes.forEach((m, i) => { m.material = Array.isArray(orig[i]) ? alb[i].map((a) => (a[1] ? glowM : depthM)) : alb[i][0][1] ? glowM : depthM; }); R.clear(); R.render(scene, cam); const G = grab();
  meshes.forEach((m, i) => { m.material = orig[i]; });
  for (let i = 0; i < alb.length; i++) for (const [m] of alb[i]) if (!(Array.isArray(orig[i]) ? (orig[i] as THREE.Material[]).includes(m) : orig[i] === m)) m.dispose();
  piv.remove(root);
  const B = new Uint8Array(S.length);
  for (let p = 0; p < S.length; p += 4) { B[p] = S[p]; B[p + 1] = D[p + 1]; B[p + 2] = G[p] > 200 && G[p + 2] > 60 ? 128 : 0; B[p + 3] = A[p + 3]; }
  return [A, B];
}
function loadImg(url: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
}

async function main() {
  const subs = subjects();
  // machines load their .glb models first
  const pre = subs.filter((s) => s.key.startsWith('machine:')).map((s) => { const r = s.build!(); return r; });
  await Promise.all(subs.filter((s) => s.glb).map((s) => loadGlb(s.glb!)));
  if (pre.length) { await new Promise((r) => setTimeout(r, Number(P.get('wait') ?? 12000))); for (const s of subs) if (s.key.startsWith('machine:')) s.build!(); await new Promise((r) => setTimeout(r, 4000)); }
  const rows = Math.ceil(subs.length / COLS), H = rows * CELL;
  const cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = H * 2; cv.style.cssText = 'position:absolute;left:0;top:0;image-rendering:pixelated';
  document.body.style.margin = '0'; document.body.style.background = '#ff00ff'; document.body.append(cv);
  const ctx = cv.getContext('2d')!; ctx.fillStyle = '#ff00ff'; ctx.fillRect(0, 0, cv.width, H); ctx.fillStyle = '#000'; ctx.fillRect(0, H, cv.width, H);
  const meta: { key: string; kind: string }[] = [];
  for (let i = 0; i < subs.length; i++) {
    const s = subs[i], x = (i % COLS) * CELL, y = Math.floor(i / COLS) * CELL;
    meta.push({ key: s.key, kind: s.kind });
    try {
      if (s.kind === 'image') {
        const im = await loadImg(s.url!); if (!im) { meta[i].kind = 'none'; continue; }
        const t = document.createElement('canvas'); t.width = t.height = CELL; const tc = t.getContext('2d')!; tc.imageSmoothingEnabled = true;
        const k = 58 / Math.max(im.naturalWidth, im.naturalHeight); const w = im.naturalWidth * k, h = im.naturalHeight * k; tc.drawImage(im, (CELL - w) / 2, (CELL - h) / 2, w, h);
        const d = tc.getImageData(0, 0, CELL, CELL).data, img = ctx.createImageData(CELL, CELL), img2 = ctx.createImageData(CELL, CELL);
        for (let p = 0; p < d.length; p += 4) {
          const a = d[p + 3] > 127; img.data[p] = a ? d[p] : 255; img.data[p + 1] = a ? d[p + 1] : 0; img.data[p + 2] = a ? d[p + 2] : 255; img.data[p + 3] = 255;
          img2.data[p] = 160; img2.data[p + 1] = 128; img2.data[p + 2] = 255; img2.data[p + 3] = 255;
        }
        ctx.putImageData(img, x, y); ctx.putImageData(img2, x, y + H);
      } else {
        const root = s.build!(); if (!root) { meta[i].kind = 'none'; continue; }
        const pose = s.pose ?? (root.userData.iconPose as { yaw: number; pitch: number } | undefined) ?? { yaw: 0.62, pitch: 0.5 };
        const r = shootModel(root, { yaw: pose.yaw ?? 0.62, pitch: pose.pitch ?? 0.5 }); if (!r) { meta[i].kind = 'none'; continue; }
        put(ctx, r[0], x, y, true); put(ctx, r[1], x, y + H, false);
      }
    } catch (e) { console.warn('pxcap', s.key, e); meta[i].kind = 'none'; }
  }
  (window as unknown as { __dbg: unknown }).__dbg = subs.filter((s) => s.key.startsWith('machine:')).slice(0, 3).map((s) => { const r = s.build!(); const out: string[] = []; r?.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh && out.length < 3) { const mt = (Array.isArray(m.material) ? m.material[0] : m.material) as AnyMat; out.push(`${s.key} ${mt.type} obc=${String(mt.onBeforeCompile).length} col=${mt.color?.getHexString()} map=${!!mt.map} vc=${mt.vertexColors} inst=${(m as THREE.InstancedMesh).isInstancedMesh} attrs=${Object.keys(m.geometry.attributes).join('/')}`); } }); return out.join(' | '); });
  (window as unknown as { __px: unknown }).__px = { cols: COLS, cell: CELL, rows, subs: meta };
  document.title = 'pxcap done ' + subs.length;
}
void main();
