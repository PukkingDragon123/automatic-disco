// DECO · ICON UNDERPAINT CAPTURE (node tools/deco/iconcap.mjs opens /src/deco/iconcap.html): every pickable deco kind
// (src/deco/kinds.ts) shot once, orthographic, 64 x 64, in the icons pipeline's sheet format (src/ui/icons8/pxcap.ts):
//   top half    ALBEDO under a flat ambient light of 1 (magenta = empty)
//   bottom half R = Lambert shade from the top-left key, G = view depth (0 near), B = flags (0)
// window.__px = { cols, cell, rows, subs: [{ key, kind }] }; the sheet becomes tools/icons/under/under_deco.png and
// names_deco.json, and `tools/blender/.venv/bin/python tools/icons/make.py --only deco:` paints the 32 x 32 icons.
import * as THREE from 'three';
import { PICKABLE, iconKey } from './kinds';
import { lpGeometry, lpMaterial } from './lp/index';
import { loadPh } from './ph';
import { decoAtlas } from './atlas';

const CELL = 64, COLS = 16;
const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
scene.add(cam);
const sun = new THREE.DirectionalLight(0xffffff, 1); sun.position.set(-0.55, 0.7, 0.45); cam.add(sun, sun.target); sun.target.position.set(0, 0, -1);
const amb = new THREE.AmbientLight(0xffffff, 1); scene.add(amb);
const shadeM = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, side: THREE.DoubleSide });
const depthM = new THREE.ShaderMaterial({
  uniforms: { uN: { value: 0 }, uF: { value: 1 } }, side: THREE.DoubleSide,
  vertexShader: 'varying float vZ; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform float uN; uniform float uF; varying float vZ; void main(){ gl_FragColor = vec4(0.0, clamp((vZ-uN)/(uF-uN),0.0,1.0), 0.0, 1.0); }',
});
const R = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
R.setPixelRatio(1); R.setSize(CELL, CELL); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NoToneMapping;

function fit(m: THREE.Mesh, yaw: number, pitch: number) {
  m.rotation.set(0, yaw, 0); m.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), r = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
  cam.position.set(c.x, c.y + Math.sin(pitch) * r * 4, c.z + Math.cos(pitch) * r * 4); cam.lookAt(c); cam.updateMatrixWorld(true);
  const mw = new THREE.Matrix4().multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld), pos = m.geometry.getAttribute('position'), v = new THREE.Vector3();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(mw); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, -v.z); z1 = Math.max(z1, -v.z); }
  const h = Math.max(x1 - x0, y1 - y0) / 2 / (58 / 64), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  cam.left = cx - h; cam.right = cx + h; cam.top = cy + h; cam.bottom = cy - h; cam.near = Math.max(0.001, z0 - 0.01); cam.far = z1 + 0.01; cam.updateProjectionMatrix();
  depthM.uniforms.uN.value = z0; depthM.uniforms.uF.value = z1;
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
function shoot(m: THREE.Mesh): [Uint8Array, Uint8Array] {
  const mat = m.material as THREE.Material;
  scene.add(m); fit(m, 0.62, 0.5);
  R.setClearColor(0x000000, 0);
  sun.visible = false; amb.visible = true; R.clear(); R.render(scene, cam); const A = grab();
  sun.visible = true; amb.visible = false;
  m.material = shadeM; R.clear(); R.render(scene, cam); const S = grab();
  m.material = depthM; R.clear(); R.render(scene, cam); const D = grab();
  m.material = mat; scene.remove(m);
  const B = new Uint8Array(S.length);
  for (let p = 0; p < S.length; p += 4) { B[p] = S[p]; B[p + 1] = D[p + 1]; B[p + 2] = 0; B[p + 3] = A[p + 3]; }
  return [A, B];
}

async function main() {
  const kinds = PICKABLE, seen = new Set<string>(), subs: { kind: string; key: string }[] = [];
  for (const k of kinds) { const key = iconKey(k); if (!seen.has(key)) { seen.add(key); subs.push({ kind: k, key }); } }
  const geos = await Promise.all(subs.map(async (s) => (s.kind.startsWith('lp:') ? lpGeometry(s.kind.slice(3)) : await loadPh(s.kind.slice(3)))));
  const rows = Math.ceil(subs.length / COLS), H = rows * CELL;
  const cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = H * 2; cv.id = 'sheet';
  document.body.append(cv);
  const ctx = cv.getContext('2d')!; ctx.fillStyle = '#ff00ff'; ctx.fillRect(0, 0, cv.width, H); ctx.fillStyle = '#000'; ctx.fillRect(0, H, cv.width, H);
  const meta: { key: string; kind: string }[] = [];
  for (let i = 0; i < subs.length; i++) {
    const s = subs[i], g = geos[i], x = (i % COLS) * CELL, y = Math.floor(i / COLS) * CELL;
    meta.push({ key: s.key, kind: g ? 'model' : 'none' });
    if (!g) continue;
    try {
      const m = new THREE.Mesh(g, s.kind.startsWith('lp:') ? lpMaterial() : decoAtlas().material);
      const [A, B] = shoot(m); put(ctx, A, x, y, true); put(ctx, B, x, y + H, false);
    } catch (e) { console.warn('deco icon', s.key, e); meta[i].kind = 'none'; }
  }
  (window as unknown as { __px: unknown }).__px = { cols: COLS, cell: CELL, rows, subs: meta };
  document.title = 'deco icons done ' + subs.length;
}
void main();
