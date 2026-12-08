// ICONS v8 · THE ICON STUDIO. Every in-game icon is a small detailed 3D model photographed the way shipped games bake
// their item icons (Satisfactory, Dyson Sphere Program, Anno): physically based materials from the MATERIAL LIBRARY,
// one lighting rig for all of them (a warm key from the upper left, a cool fill, a strong cool RIM from behind on the
// right, a warm kicker on the left, a studio environment for reflections), ACES tone mapping, a consistent 3/4
// perspective camera, MSAA on a supersampled frame, then a 2D finishing pass on the CPU at twice the final size:
// depth-darkening ambient occlusion (crevices and contacts), thin contour lines where a nearer part overlaps, a crisp
// cool rim along the upper-right silhouette, a THIN anti-aliased ink outline (about 1 CSS px) and a soft drop shadow,
// box-filtered down to the final size. Baked once per key and cached (canvas + data URL); `IconLive` re-shoots a model
// at ~20 fps only while it is hovered (a turntable), then settles back on the baked still.
// V9 4.1 (pixel look): flatter light (a soft key from the top-left, a strong sky fill, the rim and reflections turned
// well down), textures nearest-filtered so their texels show, a hard TRUE-BLACK ink outline and black inner contours,
// the finished colour snapped to the master palette, and frames of 96 px and up shot at half size then doubled with
// nearest neighbour (`pix`), so previews sit with the 32 x 32 pixel sprites.
//   bake(root, w, h?, o?) -> HTMLCanvasElement        (any Object3D; materials are used as they are)
//   pbrify(root)                                     (kit toon / Lambert / Phong materials -> MeshStandard, cached)
//   new IconLive(build, css, o) .cv .hot(on) .press() .poke() .point(x, y) .dispose()
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { onFrame } from '../kit/juice';
import { snapRGBA } from '../../art/palette';

export interface BakeOpts {
  /** model turn about its up axis (rad; 0 = its front faces the camera) */
  yaw?: number;
  /** camera elevation (rad) */
  pitch?: number;
  /** roll of the model about the view axis (rad) */
  roll?: number;
  /** vertical field of view in degrees (slight perspective) */
  fov?: number;
  /** fraction of the frame the model's silhouette fills */
  fill?: number;
  /** ink outline width in final px (auto: about px / 48) */
  outline?: number;
  /** drop shadow opacity (0 = none) */
  shadow?: number;
  /** ambient occlusion (depth darkening) strength */
  ao?: number;
  /** inner contour line strength */
  contour?: number;
  /** 2D silhouette rim strength */
  rim?: number;
  /** tone mapping exposure */
  exposure?: number;
  /** supersampling (2 or 4) */
  ss?: number;
  /** shift the framed model by a fraction of the frame (x right, y up) */
  dx?: number; dy?: number;
  /** key / rim light multipliers */
  key?: number; rimLight?: number; env?: number;
  /** ink colour (0xRRGGBB) */
  ink?: number;
  /** saturation and contrast of the finished colour */
  sat?: number; con?: number;
  /** pixel size: shoot at w/pix x h/pix and scale up by whole pixels (default 2 from 96 px up, 1 below) */
  pix?: number;
  /** a cheaper finish for live views (no AO / contour / 2D rim; the outline and shadow stay) */
  fast?: boolean;
  /** keep one framing across frames (a live view: the model moves inside a still camera) */
  lock?: FrameLock;
}
export interface FrameLock { ready: boolean; pos?: THREE.Vector3; quat?: THREE.Quaternion; proj?: THREE.Matrix4; near?: number; far?: number }
export const DEF_POSE = { yaw: 0.62, pitch: 0.42 };

let R: THREE.WebGLRenderer | null = null, dead = false, ENV: THREE.Texture | null = null;
let depthMat: THREE.ShaderMaterial | null = null;
const scene = new THREE.Scene(), pivot = new THREE.Group(), rollG = new THREE.Group();
const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 100);
const lights: { key: THREE.DirectionalLight; fill: THREE.DirectionalLight; rim: THREE.DirectionalLight; kick: THREE.DirectionalLight; top: THREE.DirectionalLight; hemi: THREE.HemisphereLight } = {} as never;

/** the studio's renderer (one offscreen WebGL context shared by every icon) */
export function studio(): THREE.WebGLRenderer | null {
  if (R || dead) return R;
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    R.setPixelRatio(1); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.0;
    R.setClearColor(0x000000, 0);
    cv.addEventListener('webglcontextlost', (e) => e.preventDefault());
    const pm = new THREE.PMREMGenerator(R); ENV = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    scene.environment = ENV; scene.environmentIntensity = 0.25;
    // the rig: fixed to the camera (the model turns, the light stays where it is in every icon)
    lights.key = new THREE.DirectionalLight(0xfff0dc, 2.1); lights.key.position.set(-3.2, 4.6, 4.2);
    lights.fill = new THREE.DirectionalLight(0xa8c4ff, 0.7); lights.fill.position.set(4.5, 0.6, 3.2);
    lights.rim = new THREE.DirectionalLight(0xcfe6ff, 4.6); lights.rim.position.set(3.6, 3.0, -4.4);
    lights.kick = new THREE.DirectionalLight(0xffc890, 0.5); lights.kick.position.set(-4.2, 1.2, -3.4);
    lights.top = new THREE.DirectionalLight(0xffffff, 0.45); lights.top.position.set(0.2, 6, 0.4);
    lights.hemi = new THREE.HemisphereLight(0xd8e0e8, 0x4a3e30, 1.1);
    for (const l of Object.values(lights)) scene.add(l);
    scene.add(rollG); rollG.add(pivot);
    depthMat = new THREE.ShaderMaterial({
      uniforms: { uNear: { value: 1 }, uFar: { value: 2 } },
      // skinned (crew rigs) and instanced meshes pose in the depth pass as they do in colour
      vertexShader: '#include <common>\n#include <skinning_pars_vertex>\nvarying float vZ; void main(){\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvec4 p = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\nvec4 mv = modelViewMatrix * p; vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uNear; uniform float uFar; varying float vZ; void main(){ float d = clamp((vZ - uNear) / (uFar - uNear), 0.0, 0.9999); vec3 e = fract(d * vec3(1.0, 255.0, 65025.0)); e -= e.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0); gl_FragColor = vec4(e, 1.0); }',
      side: THREE.DoubleSide,
    });
  } catch (e) { console.warn('icon studio: no WebGL', e); dead = true; R = null; }
  return R;
}
export function studioEnv() { studio(); return ENV; }

// ------------------------------------------------------------------ framing
const _v = new THREE.Vector3(), _m = new THREE.Matrix4();
/** aim the camera at the model and fit its projected silhouette to `fill` of a w x h frame; returns the view depth range */
function frame(root: THREE.Object3D, w: number, h: number, o: BakeOpts): [number, number] | null {
  const pitch = o.pitch ?? DEF_POSE.pitch, fov = o.fov ?? 22;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root); if (box.isEmpty()) return null;
  const sph = box.getBoundingSphere(new THREE.Sphere()), dist = sph.radius / Math.sin((fov * Math.PI) / 360) * 1.15 + 0.01;
  cam.fov = fov; cam.aspect = w / h; cam.near = Math.max(0.01, dist - sph.radius * 2); cam.far = dist + sph.radius * 2;
  cam.position.set(sph.center.x, sph.center.y + Math.sin(pitch) * dist, sph.center.z + Math.cos(pitch) * dist);
  cam.up.set(0, 1, 0); cam.lookAt(sph.center); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  root.traverseVisible((n) => {
    const m = n as THREE.Mesh; if (!m.isMesh || n.userData.noFit) return;
    const pos = m.geometry.getAttribute('position') as THREE.BufferAttribute | undefined; if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 6000));
    _m.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld);
    for (let i = 0; i < pos.count; i += step) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(_m);
      const z = -_v.z; if (z < z0) z0 = z; if (z > z1) z1 = z;
      _v.applyMatrix4(cam.projectionMatrix);
      if (_v.x < x0) x0 = _v.x; if (_v.x > x1) x1 = _v.x; if (_v.y < y0) y0 = _v.y; if (_v.y > y1) y1 = _v.y;
    }
  });
  if (!isFinite(x0)) return null;
  const fill = o.fill ?? 0.8, s = Math.min((2 * fill) / Math.max(1e-6, x1 - x0), (2 * fill) / Math.max(1e-6, y1 - y0));
  const cx = (x0 + x1) / 2 - (o.dx ?? 0) * 2 / s, cy = (y0 + y1) / 2 - (o.dy ?? 0) * 2 / s;
  cam.near = Math.max(0.005, z0 * 0.98); cam.far = z1 * 1.02 + 0.01; cam.updateProjectionMatrix();
  // scale and centre in clip space: x' = s (x - cx)
  _m.set(s, 0, 0, -s * cx, 0, s, 0, -s * cy, 0, 0, 1, 0, 0, 0, 0, 1);
  cam.projectionMatrix.premultiply(_m); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  return [z0, z1];
}

// ------------------------------------------------------------------ the 2D finishing pass helpers
/** separable box blur of a float field (r px), in place, n passes */
function blur(f: Float32Array, w: number, h: number, r: number, n = 2, tmp = new Float32Array(f.length)) {
  if (r < 1) return f;
  const k = 1 / (2 * r + 1);
  for (let p = 0; p < n; p++) {
    for (let y = 0; y < h; y++) {
      const o = y * w; let acc = 0;
      for (let i = -r; i <= r; i++) acc += f[o + Math.min(w - 1, Math.max(0, i))];
      for (let x = 0; x < w; x++) { tmp[o + x] = acc * k; acc += f[o + Math.min(w - 1, x + r + 1)] - f[o + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) acc += tmp[Math.min(h - 1, Math.max(0, i)) * w + x];
      for (let y = 0; y < h; y++) { f[y * w + x] = acc * k; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
    }
  }
  return f;
}
/** exact Euclidean distance (px) from every pixel to the nearest pixel where `seed` is set (Felzenszwalb) */
function edt(seed: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e20, f = new Float32Array(w * h), n = Math.max(w, h), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
  for (let i = 0; i < w * h; i++) f[i] = seed[i] ? 0 : INF;
  const pass = (len: number, get: (i: number) => number, set: (i: number, x: number) => void) => {
    for (let q = 0; q < len; q++) g[q] = get(q);
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + g[v[k]]; set(q, d[q]); }
  };
  for (let x = 0; x < w; x++) pass(h, (i) => f[i * w + x], (i, val) => { f[i * w + x] = val; });
  for (let y = 0; y < h; y++) pass(w, (i) => f[y * w + i], (i, val) => { f[y * w + i] = val; });
  for (let i = 0; i < w * h; i++) f[i] = Math.sqrt(f[i]);
  return f;
}

// ------------------------------------------------------------------ bake
let rt: THREE.WebGLRenderTarget | null = null;
/** photograph a model as a finished icon, w x h device px (h defaults to w). The model is put back where it was. */
const pixBuf = typeof document !== 'undefined' ? document.createElement('canvas') : (undefined as unknown as HTMLCanvasElement);
export function bake(root: THREE.Object3D, w: number, h = w, o: BakeOpts = {}, out?: HTMLCanvasElement): HTMLCanvasElement {
  w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h));
  const cv = out ?? document.createElement('canvas'); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const pix = Math.max(1, Math.round(o.pix ?? (Math.min(w, h) >= 96 ? 2 : 1)));
  if (pix > 1) {
    const lo = bake(root, Math.round(w / pix), Math.round(h / pix), { ...o, pix: 1, outline: o.outline !== undefined ? Math.max(1, o.outline / pix) : 1 }, pixBuf);
    const g = cv.getContext('2d')!; g.imageSmoothingEnabled = false; g.clearRect(0, 0, w, h); g.drawImage(lo, 0, 0, lo.width, lo.height, 0, 0, lo.width * pix, lo.height * pix);
    return cv;
  }
  const r = studio(); if (!r || !depthMat) return cv;
  const pose = { ...DEF_POSE, ...((root.userData.iconPose ?? {}) as BakeOpts), ...o };
  const fast = !!pose.fast, ss = pose.ss ?? (fast ? (w * h > 200000 ? 1 : 2) : w * h <= 160 * 160 ? 4 : 2), SW = w * ss, SH = h * ss, HW = w * 2, HH = h * 2, f = ss / 2;
  const prevParent = root.parent, prevPos = root.position.clone(), prevRot = root.rotation.clone();
  pivot.add(root); pivot.rotation.set(0, pose.yaw ?? 0, 0);
  rollG.rotation.set(0, 0, 0); rollG.updateMatrixWorld(true);
  // a model's own lights (portrait rigs) would change the rig and recompile every material: hidden while shot
  const hid: THREE.Object3D[] = []; root.traverse((n) => { if ((n as THREE.Light).isLight && n.visible) { n.visible = false; hid.push(n); } });
  const lk = pose.lock;
  if (lk?.ready) {
    cam.position.copy(lk.pos!); cam.quaternion.copy(lk.quat!); cam.near = lk.near!; cam.far = lk.far!; cam.updateMatrixWorld(true);
    cam.projectionMatrix.copy(lk.proj!); cam.projectionMatrixInverse.copy(lk.proj!).invert();
    if (pose.roll) rollG.rotation.z = pose.roll; rollG.updateMatrixWorld(true);
  } else {
    const zr = frame(rollG, w, h, pose);
    if (!zr) { for (const n of hid) n.visible = true; pivot.remove(root); prevParent?.add(root); return cv; }
    if (pose.roll) { rollG.rotation.z = pose.roll; frame(rollG, w, h, pose); }
    if (lk) { lk.pos = cam.position.clone(); lk.quat = cam.quaternion.clone(); lk.proj = cam.projectionMatrix.clone(); lk.near = cam.near; lk.far = cam.far; lk.ready = true; }
  }
  lights.key.intensity = 2.1 * (pose.key ?? 1); lights.rim.intensity = 1.1 * (pose.rimLight ?? 1); scene.environmentIntensity = 0.25 * (pose.env ?? 1);
  r.toneMappingExposure = pose.exposure ?? 1.0;
  // depth (no MSAA) at twice the final size
  if (!rt || rt.width !== HW || rt.height !== HH) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(HW, HH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true }); }
  depthMat.uniforms.uNear.value = cam.near; depthMat.uniforms.uFar.value = cam.far;
  const dep = fast ? new Uint8Array(0) : new Uint8Array(HW * HH * 4), col = new Uint8Array(SW * SH * 4);
  try {
    if (!fast) {
      scene.overrideMaterial = depthMat; r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, cam);
      r.readRenderTargetPixels(rt, 0, 0, HW, HH, dep);
    }
    scene.overrideMaterial = null; r.setRenderTarget(null); r.setClearColor(0x000000, 0);
    const c = r.domElement; if (c.width !== SW || c.height !== SH) r.setSize(SW, SH, false);
    r.setViewport(0, 0, SW, SH); r.clear(); r.render(scene, cam);
    const gl = r.getContext(); gl.readPixels(0, 0, SW, SH, gl.RGBA, gl.UNSIGNED_BYTE, col);
  } finally {
    scene.overrideMaterial = null; r.setRenderTarget(null);
    for (const n of hid) n.visible = true;
    pivot.remove(root); root.position.copy(prevPos); root.rotation.copy(prevRot); prevParent?.add(root);
  }
  if (fast) finishFast(col, SW, ss, w, h, pose, cv); else finish(col, dep, SW, SH, HW, HH, f, w, h, pose, cv);
  return cv;
}
/** the live finish: resolve, a thin ink outline (exact distance), a soft shadow, colour (no AO / contours / 2D rim) */
function finishFast(col: Uint8Array, SW: number, ss: number, w: number, h: number, o: BakeOpts, cv: HTMLCanvasElement) {
  const n = w * h, R2 = new Float32Array(n), G2 = new Float32Array(n), B2 = new Float32Array(n), A2 = new Float32Array(n), k = 1 / (ss * ss * 255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const q = (((h - 1 - y) * ss + (ss - 1 - j)) * SW + x * ss + i) * 4; r += col[q]; g += col[q + 1]; b += col[q + 2]; a += col[q + 3]; }
    const p = y * w + x; R2[p] = r * k; G2[p] = g * k; B2[p] = b * k; A2[p] = a * k;
  }
  const ow = o.outline ?? Math.min(2.5, Math.max(1, w / 46)), inkC = o.ink ?? INK_DEF, ir = ((inkC >> 16) & 255) / 255, ig = ((inkC >> 8) & 255) / 255, ib = (inkC & 255) / 255;
  const mask = new Uint8Array(n); for (let p = 0; p < n; p++) mask[p] = A2[p] >= 0.5 ? 1 : 0;
  const dout = edt(mask, w, h);
  for (let p = 0; p < n; p++) { const oa = dout[p] <= ow + 0.25 ? 1 : 0; if (oa <= 0) continue; const u = oa * (1 - A2[p]); R2[p] += ir * u; G2[p] += ig * u; B2[p] += ib * u; A2[p] += u; }
  const sh = o.shadow ?? 0.42;
  if (sh > 0) {
    const S = new Float32Array(n), oy = Math.max(1, Math.round(h * 0.035));
    for (let y = oy; y < h; y++) for (let x = 0; x < w; x++) S[y * w + x] = A2[(y - oy) * w + x];
    blur(S, w, h, Math.max(1, Math.round(w * 0.022)), 2);
    for (let p = 0; p < n; p++) { const a = S[p] * sh * (1 - A2[p]); if (a <= 0) continue; A2[p] += a; }
  }
  const g = cv.getContext('2d')!, img = g.createImageData(w, h), d = img.data, sat = o.sat ?? 1.14, con = o.con ?? 1.05;
  for (let p = 0; p < n; p++) {
    const a = Math.min(1, A2[p]); if (a <= 0.002) continue;
    let r = R2[p] / a, gg = G2[p] / a, b = B2[p] / a; const l = r * 0.3 + gg * 0.59 + b * 0.11;
    r = (l + (r - l) * sat - 0.5) * con + 0.5; gg = (l + (gg - l) * sat - 0.5) * con + 0.5; b = (l + (b - l) * sat - 0.5) * con + 0.5;
    d[p * 4] = Math.max(0, Math.min(255, r * 255)); d[p * 4 + 1] = Math.max(0, Math.min(255, gg * 255)); d[p * 4 + 2] = Math.max(0, Math.min(255, b * 255)); d[p * 4 + 3] = a * 255;
  }
  snapRGBA(d);
  g.putImageData(img, 0, 0);
}

const INK_DEF = 0x000000;
/** the 2D pass: resolve to 2x, AO, contours, rim, outline, down to 1x, drop shadow */
function finish(col: Uint8Array, dep: Uint8Array, SW: number, _SH: number, HW: number, HH: number, f: number, w: number, h: number, o: BakeOpts, cv: HTMLCanvasElement) {
  const N = HW * HH, Cr = new Float32Array(N), Cg = new Float32Array(N), Cb = new Float32Array(N), A = new Float32Array(N), D = new Float32Array(N);
  const kf = 1 / (f * f * 255);
  for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) {
      const k = (((HH - 1 - y) * f + (f - 1 - j)) * SW + x * f + i) * 4;
      r += col[k]; g += col[k + 1]; b += col[k + 2]; a += col[k + 3];
    }
    const p = y * HW + x; Cr[p] = r * kf; Cg[p] = g * kf; Cb[p] = b * kf; A[p] = a * kf;
    const kd = ((HH - 1 - y) * HW + x) * 4;
    D[p] = dep[kd + 3] > 0 ? dep[kd] / 255 + dep[kd + 1] / 65025 + dep[kd + 2] / 16581375 : 1;
  }
  // ambient occlusion by unsharp-masking the depth (a wide and a tight radius): a pixel behind its surroundings is shaded
  const ao = o.ao ?? 0.3, contour = o.contour ?? 0.85, rimK = o.rim ?? 0.15;
  if (ao > 0) {
    const big = blur(D.slice(), HW, HH, Math.max(2, Math.round(HW * 0.045)), 2), small = blur(D.slice(), HW, HH, Math.max(1, Math.round(HW * 0.012)), 2);
    for (let p = 0; p < N; p++) {
      if (A[p] <= 0) continue;
      const o1 = Math.max(0, D[p] - big[p]) * 3.2, o2 = Math.max(0, D[p] - small[p]) * 7;
      const k = 1 - ao * Math.min(0.85, o1 * 0.6 + o2 * 0.7);
      Cr[p] *= k; Cg[p] *= k; Cb[p] *= k;
    }
  }
  // contour lines on the far side of a depth step
  if (contour > 0) {
    const thr = 0.03, ink = 0;
    const L = new Float32Array(N);
    for (let y = 1; y < HH - 1; y++) for (let x = 1; x < HW - 1; x++) {
      const p = y * HW + x; if (A[p] < 0.5 || D[p] >= 1) continue;
      const d = D[p], s = Math.max(d - D[p - 1], d - D[p + 1], d - D[p - HW], d - D[p + HW]);
      if (s > thr) L[p] = Math.min(1, (s - thr) / thr + 0.35);
    }
    for (let p = 0; p < N; p++) { if (!L[p]) continue; const k = L[p] * contour; Cr[p] += (ink * A[p] * 0.4 - Cr[p]) * k; Cg[p] += (ink * A[p] * 0.45 - Cg[p]) * k; Cb[p] += (ink * A[p] * 0.55 - Cb[p]) * k; }
  }
  // silhouette: inside distance + outward normal (from a softened alpha) for the rim; outside distance for the ink
  const mask = new Uint8Array(N), bgm = new Uint8Array(N);
  for (let p = 0; p < N; p++) { mask[p] = A[p] >= 0.5 ? 1 : 0; bgm[p] = mask[p] ? 0 : 1; }
  if (rimK > 0) {
    const din = edt(bgm, HW, HH), As = blur(A.slice(), HW, HH, Math.max(1, Math.round(HW / 96)), 1);
    const rw = Math.max(1.6, HW / 70), rx = 0.62, ry = -0.78;
    for (let y = 1; y < HH - 1; y++) for (let x = 1; x < HW - 1; x++) {
      const p = y * HW + x; if (!mask[p] || din[p] > rw + 1) continue;
      let gx = As[p + 1] - As[p - 1], gy = As[p + HW] - As[p - HW]; const gl = Math.hypot(gx, gy); if (gl < 1e-4) continue;
      gx = -gx / gl; gy = -gy / gl;
      const dir = gx * rx + gy * ry; if (dir <= 0) continue;
      const k = rimK * Math.pow(dir, 1.4) * Math.max(0, 1 - (din[p] - 0.5) / rw) * 0.75;
      Cr[p] += (0.86 * A[p] - Cr[p]) * k; Cg[p] += (0.94 * A[p] - Cg[p]) * k; Cb[p] += (1.0 * A[p] - Cb[p]) * k;
    }
  }
  const ow = (o.outline ?? Math.min(2.5, Math.max(1, w / 46))) * 2;
  const inkC = o.ink ?? INK_DEF, ir = ((inkC >> 16) & 255) / 255, ig = ((inkC >> 8) & 255) / 255, ib = (inkC & 255) / 255;
  if (ow > 0) {
    const dout = edt(mask, HW, HH);
    for (let p = 0; p < N; p++) {
      const oa = dout[p] <= ow + 0.25 ? 1 : 0; if (oa <= 0) continue;
      const u = oa * (1 - A[p]); Cr[p] += ir * u; Cg[p] += ig * u; Cb[p] += ib * u; A[p] += u;
    }
  }
  // down to the final size
  const n = w * h, R2 = new Float32Array(n), G2 = new Float32Array(n), B2 = new Float32Array(n), A2 = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, q = (y * 2) * HW + x * 2;
    R2[p] = (Cr[q] + Cr[q + 1] + Cr[q + HW] + Cr[q + HW + 1]) * 0.25; G2[p] = (Cg[q] + Cg[q + 1] + Cg[q + HW] + Cg[q + HW + 1]) * 0.25;
    B2[p] = (Cb[q] + Cb[q + 1] + Cb[q + HW] + Cb[q + HW + 1]) * 0.25; A2[p] = (A[q] + A[q + 1] + A[q + HW] + A[q + HW + 1]) * 0.25;
  }
  // a soft drop shadow straight down
  const sh = o.shadow ?? 0.42;
  if (sh > 0) {
    const S = new Float32Array(n), oy = Math.max(1, Math.round(h * 0.035)), ox = Math.round(w * 0.008);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sy = y - oy, sx = x - ox; if (sy >= 0 && sx >= 0 && sx < w) S[y * w + x] = A2[sy * w + sx]; }
    blur(S, w, h, Math.max(1, Math.round(w * 0.022)), 3);
    for (let p = 0; p < n; p++) { const a = S[p] * sh * (1 - A2[p]); if (a <= 0) continue; R2[p] += 0.01 * a; G2[p] += 0.012 * a; B2[p] += 0.016 * a; A2[p] += a; }
  }
  const g = cv.getContext('2d')!, img = g.createImageData(w, h), d = img.data, sat = o.sat ?? 1.14, con = o.con ?? 1.05;
  for (let p = 0; p < n; p++) {
    const a = Math.min(1, A2[p]); if (a <= 0.002) continue;
    let r = R2[p] / a, gg = G2[p] / a, b = B2[p] / a;
    const l = r * 0.3 + gg * 0.59 + b * 0.11;
    r = (l + (r - l) * sat - 0.5) * con + 0.5; gg = (l + (gg - l) * sat - 0.5) * con + 0.5; b = (l + (b - l) * sat - 0.5) * con + 0.5;
    d[p * 4] = Math.max(0, Math.min(255, r * 255)); d[p * 4 + 1] = Math.max(0, Math.min(255, gg * 255)); d[p * 4 + 2] = Math.max(0, Math.min(255, b * 255)); d[p * 4 + 3] = a * 255;
  }
  snapRGBA(d);
  g.putImageData(img, 0, 0);
}

// ------------------------------------------------------------------ converting older models
const conv = new Map<string, THREE.Material>();
const texConv = new Map<string, THREE.Texture>();
function smoothTex(t: THREE.Texture | null): THREE.Texture | null {
  if (!t) return null;
  let c = texConv.get(t.uuid);
  if (!c) { c = t.clone(); c.magFilter = THREE.NearestFilter; c.minFilter = THREE.NearestFilter; c.generateMipmaps = false; c.anisotropy = 1; c.colorSpace = THREE.SRGBColorSpace; c.needsUpdate = true; texConv.set(t.uuid, c); }
  return c;
}
/** a physically based stand-in for a kit toon / Lambert / Phong / Basic material (cached per source material) */
export function pbrMat(src: THREE.Material): THREE.Material {
  if ((src as THREE.MeshStandardMaterial).isMeshStandardMaterial) return src;
  const hit = conv.get(src.uuid); if (hit) return hit;
  let out: THREE.MeshStandardMaterial;
  const u = (src as THREE.ShaderMaterial).uniforms;
  if (u && u.uColor) {
    const c = u.uColor.value as THREE.Vector3, e = u.uEmissive?.value as THREE.Vector3 | undefined, metal = u.uMetal?.value ?? 0, gloss = u.uGloss?.value ?? 0.2, op = u.uOpacity?.value ?? 1;
    out = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(c.x, c.y, c.z), map: smoothTex(u.uMap?.value ?? null), metalness: Math.min(0.55, metal * 0.6), roughness: Math.max(0.5, 0.82 - gloss * 0.4),
      emissive: e ? new THREE.Color(e.x, e.y, e.z).multiplyScalar(3.2) : new THREE.Color(0), transparent: op < 1, opacity: op, side: src.side,
      clearcoat: 0,
    });
  } else {
    const s = src as THREE.MeshPhongMaterial;
    out = new THREE.MeshStandardMaterial({
      color: s.color?.clone() ?? new THREE.Color(0xffffff), map: smoothTex(s.map ?? null), metalness: 0.1, roughness: 0.7,
      emissive: s.emissive?.clone() ?? new THREE.Color(0), emissiveIntensity: (s.emissiveIntensity ?? 1) * 1.5, emissiveMap: smoothTex(s.emissiveMap ?? null),
      transparent: s.transparent, opacity: s.opacity, side: s.side, alphaTest: s.alphaTest, vertexColors: s.vertexColors,
    });
  }
  conv.set(src.uuid, out);
  return out;
}
/** swap every material under root for its physically based stand-in (in place; returns root) */
export function pbrify(root: THREE.Object3D): THREE.Object3D {
  root.traverse((n) => {
    const m = n as THREE.Mesh; if (!m.isMesh) return;
    if ((n as THREE.LineSegments).isLineSegments || (n as unknown as THREE.Points).isPoints) { n.visible = false; return; }
    m.material = Array.isArray(m.material) ? m.material.map(pbrMat) : pbrMat(m.material);
  });
  return root;
}

// ------------------------------------------------------------------ live (hovered) icons
/** the UI's own zoom on top of the device ratio (the HUD registers hudZoom: drawn at 2x on 2560-class screens) */
let uiZoom = () => 1;
export function setUiZoom(f: () => number) { uiZoom = f; }
/** device pixels per css pixel for a studio canvas: the device ratio x the UI zoom */
export const dpr = () => Math.max(1, Math.min(4, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) * uiZoom()));
export interface LiveOpts extends BakeOpts {
  /** css size (w, h) */
  w: number; h?: number;
  /** device pixels per css pixel (default the screen's) */
  res?: number;
  /** spin speed while hot (rad/s); 0 = a gentle sway instead */
  hotSpin?: number;
  /** animate parts (t, hot 0..1) */
  anim?: (root: THREE.Object3D, t: number, hot: number) => void;
  /** a ready still for the resting pose (else baked on first show) */
  still?: HTMLCanvasElement | null;
}
/** a studio icon that turns while hovered (re-shot at ~20 fps through the full pipeline), a still at rest */
export class IconLive {
  readonly cv: HTMLCanvasElement;
  private root: THREE.Object3D | null = null; private building = false;
  private hotK = 0; private isHot = false; private ang = 0; private t = 0; private acc = 0; private stop: (() => void) | null = null;
  private pressK = 0; private pokeK = 0;
  private rest: HTMLCanvasElement | null;
  constructor(private build: () => THREE.Object3D | Promise<THREE.Object3D | null>, private o: LiveOpts) {
    this.cv = document.createElement('canvas'); this.cv.className = 'k7-model i8-live';
    const W = o.w, H = o.h ?? o.w, d = Math.min(4, o.res ?? dpr());
    this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); this.cv.style.width = W + 'px'; this.cv.style.height = H + 'px'; this.cv.style.imageRendering = 'auto';
    this.rest = o.still ?? null;
    if (this.rest) this.blit(this.rest);
    else this.ensure().then(() => queueShot(() => { if (!this.rest && !this.isHot) this.shoot(0); }));
  }
  private async ensure() {
    if (this.root || this.building) return; this.building = true;
    const r = await this.build(); this.root = r ? pbrify(r) : null; this.building = false;
  }
  private blit(c: HTMLCanvasElement) { const g = this.cv.getContext('2d')!; g.clearRect(0, 0, this.cv.width, this.cv.height); g.drawImage(c, 0, 0, this.cv.width, this.cv.height); }
  private shoot(ang: number) {
    if (!this.root) return;
    this.o.anim?.(this.root, this.t, this.hotK);
    const ip = (this.root.userData.iconPose ?? {}) as BakeOpts, y0 = this.o.yaw ?? ip.yaw ?? DEF_POSE.yaw;
    const c = bake(this.root, this.cv.width, this.cv.height, { ...this.o, yaw: y0 + ang, pitch: (this.o.pitch ?? ip.pitch ?? DEF_POSE.pitch) - this.pressK * 0.12, fill: (this.o.fill ?? ip.fill ?? 0.8) * (1 + this.pokeK * 0.04 - this.pressK * 0.05) });
    if (ang === 0 && !this.rest && !this.isHot) this.rest = c;
    this.blit(c);
  }
  hot(on: boolean) {
    if (on === this.isHot) return; this.isHot = on;
    if (on && !this.stop) {
      void this.ensure();
      this.stop = onFrame((dt) => {
        this.t += dt; this.hotK += ((this.isHot ? 1 : 0) - this.hotK) * Math.min(1, dt * 6);
        this.pressK *= Math.max(0, 1 - dt * 8); this.pokeK *= Math.max(0, 1 - dt * 6);
        const spin = this.o.hotSpin ?? 1.6;
        if (this.isHot) this.ang += dt * spin * this.hotK;
        else { const TAU = Math.PI * 2, r = ((this.ang % TAU) + TAU) % TAU; this.ang = r > Math.PI ? r + (TAU - r) * Math.min(1, dt * 5) : r * (1 - Math.min(1, dt * 5)); }
        const ang = spin ? this.ang : Math.sin(this.t * 2.2) * 0.35 * this.hotK;
        const settled = !this.isHot && Math.abs(Math.sin(this.ang / 2)) < 0.01 && this.hotK < 0.02 && this.pressK < 0.01;
        if (settled) { this.ang = 0; if (this.rest) this.blit(this.rest); else this.shoot(0); this.stop?.(); this.stop = null; return false; }
        this.acc += dt; if (this.acc < 1 / 20) return true; this.acc = 0;
        if (this.cv.isConnected) this.shoot(ang);
        return true;
      });
    }
  }
  press(k = 1) { this.pressK = Math.max(this.pressK, k); }
  poke(k = 8) { this.pokeK = Math.max(this.pokeK, Math.min(1, Math.abs(k) / 8)); }
  point(_x: number, _y: number) { /* the turntable ignores the pointer */ }
  state() { return {}; }
  dispose() { this.stop?.(); this.stop = null; this.cv.remove(); }
}

// ------------------------------------------------------------------ shared shot queue
const shotQ: (() => void)[] = [];
let shotOn = false;
/** run a shot soon, a few per frame (many live icons appearing at once do not stall one frame) */
export function queueShot(f: () => void) {
  shotQ.push(f); if (shotOn) return; shotOn = true;
  onFrame(() => { const t0 = performance.now(); do { try { shotQ.shift()!(); } catch (e) { console.warn('icon shot', e); } } while (shotQ.length && performance.now() - t0 < 10); if (!shotQ.length) { shotOn = false; return false; } return true; });
}

// ------------------------------------------------------------------ continuously live views (the turret, turntables)
export interface StudioViewOpts extends BakeOpts {
  w: number; h?: number;
  /** device pixels per css pixel (default the screen's; a zoomed HUD passes dpr x zoom) */
  res?: number;
  /** frames per second while visible (busy or hot), and while idle */
  fps?: number; idleFps?: number;
  /** true while something moves that should run at full rate */
  busy?: (root: THREE.Object3D) => boolean;
  /** turn speed at rest / while hot (rad/s) and an idle sway amplitude (rad) */
  spin?: number; hotSpin?: number; rock?: number;
  anim?: (root: THREE.Object3D, t: number, hot: number) => void;
}
/** a studio view that re-shoots its model every frame (fast finish, one framing held): ModelView's API for the parts
 *  callers use (cv, hot, press, poke, point, state, yaw, root, dispose) */
export class StudioView {
  readonly cv: HTMLCanvasElement;
  root: THREE.Object3D | null = null;
  yaw = 0;
  private lock: FrameLock = { ready: false }; private meshes = -1;
  private t = 0; private acc = 1; private hotK = 0; private isHot = false; private pressK = 0; private pokeK = 0; private spinA = 0;
  private seen = 0; private vis = true; private dead = false; private stop: () => void;
  constructor(build: () => THREE.Object3D | Promise<THREE.Object3D | null>, private o: StudioViewOpts) {
    const W = o.w, H = o.h ?? o.w, d = Math.min(4, o.res ?? dpr());
    this.cv = document.createElement('canvas'); this.cv.className = 'k7-model i8-live';
    this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d);
    Object.assign(this.cv.style, { width: W + 'px', height: H + 'px', imageRendering: 'auto' });
    const r = build();
    if (r && typeof (r as Promise<unknown>).then === 'function') void (r as Promise<THREE.Object3D | null>).then((x) => { this.root = x; });
    else this.root = r as THREE.Object3D;
    this.stop = onFrame((dt) => {
      if (this.dead) return false;
      this.t += dt; this.acc += dt;
      this.hotK += ((this.isHot ? 1 : 0) - this.hotK) * Math.min(1, dt * 6);
      this.pressK *= Math.max(0, 1 - dt * 8); this.pokeK *= Math.max(0, 1 - dt * 5);
      this.spinA += dt * ((this.o.spin ?? 0) * (1 - this.hotK) + (this.o.hotSpin ?? 0) * this.hotK);
      this.seen -= dt;
      if (this.seen <= 0) { this.seen = 0.5; if (!this.cv.isConnected) this.vis = false; else { const b = this.cv.getBoundingClientRect(); this.vis = b.width > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth; } }
      if (!this.root) return true;
      this.o.anim?.(this.root, this.t, this.hotK);
      const fps = this.isHot || this.hotK > 0.05 || this.pressK > 0.02 || this.pokeK > 0.02 || (this.o.busy?.(this.root) ?? true) ? this.o.fps ?? 12 : this.o.idleFps ?? this.o.fps ?? 12;
      if (!this.vis || this.acc < 1 / fps) return true;
      this.acc = 0; this.shoot();
      return true;
    });
  }
  private shoot() {
    const root = this.root!; pbrify(root);
    let n = 0; root.traverse((x) => { if ((x as THREE.Mesh).isMesh) n++; });
    if (n !== this.meshes) { this.meshes = n; this.lock.ready = false; }
    const ip = (root.userData.iconPose ?? {}) as BakeOpts;
    this.yaw = (this.o.yaw ?? ip.yaw ?? DEF_POSE.yaw) + this.spinA + Math.sin(this.t * 0.7) * (this.o.rock ?? 0) * (1 - this.hotK) + Math.sin(this.t * 9) * this.pokeK * 0.08;
    bake(root, this.cv.width, this.cv.height, { ...this.o, yaw: this.yaw, pitch: (this.o.pitch ?? ip.pitch ?? DEF_POSE.pitch) - this.pressK * 0.1, fast: true, lock: this.lock }, this.cv);
  }
  state<T = Record<string, unknown>>(): T | null { return (this.root?.userData.state ?? this.root?.children[0]?.userData.state ?? null) as T | null; }
  hot(on: boolean) { this.isHot = on; }
  press(k = 1) { this.pressK = Math.max(this.pressK, Math.min(1, k)); }
  poke(k = 8) { this.pokeK = Math.max(this.pokeK, Math.min(1, Math.abs(k) / 8)); }
  point(_x: number, _y: number) { /* no tilt toward the pointer */ }
  /** refit the framing (after the model changed size) */
  refit() { this.lock.ready = false; }
  dispose() { this.dead = true; this.stop(); this.cv.remove(); }
}
