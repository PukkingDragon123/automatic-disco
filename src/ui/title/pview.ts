// Small live 3D views for the title's panels, at full device resolution (no pixel grid):
//   new PlanetView(w, h)   a world in its own little renderer (planetHD: relief, clouds, the air's halo), turning
//                          slowly; setWorld(planet), setSel(region id) turns the picked region to face you and lights it
//   portraitHD(renderer, id, css)   a person's head and shoulders rendered from their own rig (src/limbo/human)
import * as THREE from 'three';
import type { Planet } from '../../world/planet';
import { planetHD, bakePlanet, type PlanetHD } from './planetHD';
import { buildHuman } from '../../limbo/human/model';
import { onFrame } from '../kit/juice';

let uiZoom = 1, lastDpr = 0;
const zoomFns = new Set<() => void>();
/** the title's CSS zoom (its canvases paint at device ratio x zoom, so they stay sharp at 2x UI); when the drawing
 *  resolution changes (a resize to another step, a move to another screen) every subscriber repaints */
export function setUiZoom(z: number) {
  uiZoom = Math.max(1, z);
  const d = DPR(); if (lastDpr && d !== lastDpr) zoomFns.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  lastDpr = d;
}
export const DPR = () => Math.max(1, Math.min(4, (devicePixelRatio || 1) * uiZoom));
/** call fn whenever the title's drawing resolution changes; returns the unsubscribe */
export function onUiZoom(fn: () => void): () => void { zoomFns.add(fn); return () => zoomFns.delete(fn); }
/** The text faces are pixel fonts, crisp only at whole multiples of their grid on the device: OW Text (Pixeloid Sans,
 *  9 px) for the small text, OW Sub (Jersey 15, 27 px) for the large. The title's text sizes, in css px under its
 *  zoom, snapped to those: small text takes the multiple of 9 nearest 18 css px (1.5x UI: 27 device px, 18 css), large
 *  the multiple of 27 nearest 27 css px (1.5x: 54 device px, 36 css). The ink outline is one font pixel of the small
 *  face and two of the large, in whole device px. `k` is how much wider the small text runs than the 16 px face the
 *  layouts were drawn for (layouts that hold text widen by it) */
export function uiFont(z = uiZoom) {
  const s = Math.max(1, (devicePixelRatio || 1) * Math.max(1, z));
  const m16 = Math.max(2, Math.round(2 * s)), m32 = Math.max(1, Math.round(s));
  const f16 = (9 * m16) / s, f32 = (27 * m32) / s;
  return { f16, l16: (10 * m16) / s, p16: m16 / s, f32, l32: (33 * m32) / s, p32: (2 * m32) / s, k: f16 / 14 };
}

export class PlanetView {
  readonly cv: HTMLCanvasElement;
  private r: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
  private p: PlanetHD | null = null; private world: Planet | null = null;
  private want = new THREE.Quaternion(); private turning = false; private yaw = 0;
  private stop: () => void; private unzoom: () => void; private dead = false; private t = 0;
  private stars: THREE.Points;
  constructor(readonly w: number, readonly h: number) {
    const cv = this.cv = document.createElement('canvas');
    const d = DPR(); cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.style.display = 'block';
    try {
      this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'low-power' });
      this.r.setPixelRatio(1); this.r.setSize(cv.width, cv.height, false); this.r.outputColorSpace = THREE.SRGBColorSpace;
      this.r.setClearColor(0x03050a, 1);
    } catch (e) { console.warn('planet view: no WebGL', e); this.r = null; }
    this.cam.aspect = w / h; this.cam.position.set(0, 0.25, 3.3); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix();
    // a few stars behind
    const n = 260, P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(30); if (v.z > 0) v.z *= -1; P.set([v.x, v.y, v.z], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9aa8c0, size: 1.4 * d, sizeAttenuation: false }));
    this.scene.add(this.stars);
    this.stop = onFrame((dt) => { this.frame(dt); return !this.dead; });
    this.unzoom = onUiZoom(() => {
      const k = DPR(); cv.width = Math.round(w * k); cv.height = Math.round(h * k); this.r?.setSize(cv.width, cv.height, false);
      (this.stars.material as THREE.PointsMaterial).size = 1.4 * k;
    });
  }
  /** QA: the baked maps of the world on show, drawn into a canvas on the page (window.__pview.dump()) */
  dump() {
    if (!this.r || !this.world) return null;
    const b = bakePlanet(this.r, this.world, 1024), out = document.createElement('canvas'); out.width = 1024; out.height = 1024;
    const g = out.getContext('2d')!;
    b.rts.slice(0, 2).forEach((rt, k) => { const px = new Uint8Array(rt.width * rt.height * 4); this.r!.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px); const im = g.createImageData(rt.width, rt.height); im.data.set(px); g.putImageData(im, 0, k * 512); });
    out.style.cssText = 'position:fixed;left:0;top:0;width:1024px;height:1024px;z-index:99999'; document.body.append(out);
    return [b.rts[0].width, b.rts[0].height];
  }
  setWorld(p: Planet) {
    (window as unknown as { __pview: PlanetView }).__pview = this;
    if (!this.r || this.world?.seed === p.seed) return;
    this.world = p;
    if (this.p) { this.scene.remove(this.p.group); this.p.dispose(); }
    this.p = planetHD(this.r, p, { gb: false, size: 1024, segs: 96, expo: 0.95, bump: 8 });
    this.p.sun.set(-0.82, 0.38, 0.42).normalize();
    this.p.group.rotation.set(0.25, this.yaw, 0);
    this.scene.add(this.p.group);
    this.turning = false;
  }
  /** light a region and turn it to face the viewer (null: let the world turn freely) */
  setSel(p: Planet, regionId: number | null) {
    if (!this.p) return;
    this.p.setSel(regionId ?? -1);
    const r = regionId === null ? null : p.regions.find((x) => x.id === regionId);
    if (!r) { this.turning = false; return; }
    const c = new THREE.Vector3(...r.c).normalize();
    this.want.setFromUnitVectors(c, new THREE.Vector3(-0.18, 0.28, 1).normalize());
    this.turning = true;
  }
  private frame(dt: number) {
    if (!this.r || !this.p || !this.cv.isConnected) return;
    this.t += dt;
    const g = this.p.group;
    if (this.turning) g.quaternion.slerp(this.want, 1 - Math.exp(-dt * 3.2));
    else { this.yaw += dt * 0.12; g.rotation.y = this.yaw; }
    this.p.update(dt, this.t);
    this.r.render(this.scene, this.cam);
  }
  dispose() {
    this.dead = true; this.stop(); this.unzoom();
    this.p?.dispose(); this.stars.geometry.dispose(); (this.stars.material as THREE.Material).dispose();
    this.r?.dispose(); this.r?.forceContextLoss?.(); this.r = null;
  }
}

const faces = new Map<string, HTMLCanvasElement>();
/** a crew member's portrait at full resolution (css px square, drawn at the device ratio), cached */
export function portraitHD(renderer: THREE.WebGLRenderer, id: string, css = 64): HTMLCanvasElement | null {
  const d = DPR(), S = Math.round(css * d), key = id + '|' + S;
  const hit = faces.get(key); if (hit) return copy(hit, css);
  let model;
  try { model = buildHuman(id, { scale: 1 }); } catch (e) { console.warn('portrait', id, e); return null; }
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xe8f0ff, 0x3a3028, 1.9));
  const key1 = new THREE.DirectionalLight(0xfff0d8, 3.0); key1.position.set(-1.4, 2.0, 2.4); scene.add(key1);
  const rim = new THREE.DirectionalLight(0x8ab8ff, 2.2); rim.position.set(2.2, 1.2, -1.6); scene.add(rim);
  scene.add(model.root);
  try { model.rig.setExpression('neutral'); for (let i = 0; i < 4; i++) model.update(0.016, { speed: 0 } as never); } catch { /* a still pose is fine */ }
  model.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model.root), top = box.max.y;
  const cam = new THREE.PerspectiveCamera(22, 1, 0.05, 20), yaw = 0.38;
  cam.position.set(Math.sin(yaw) * 1.45, top - 0.2, Math.cos(yaw) * 1.45); cam.lookAt(0, top - 0.25, 0);
  const SS = S * 2;
  const rt = new THREE.WebGLRenderTarget(SS, SS, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, samples: 4 });
  const prev = renderer.getRenderTarget(), pc = new THREE.Color(); renderer.getClearColor(pc); const pa = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
  const px = new Uint8Array(SS * SS * 4); renderer.readRenderTargetPixels(rt, 0, 0, SS, SS, px);
  renderer.setRenderTarget(prev); renderer.setClearColor(pc, pa); rt.dispose();
  try { model.dispose(); } catch { /* */ }
  // flip, then down to the display size (smooth), then a thin ink rim round the silhouette
  const big = document.createElement('canvas'); big.width = big.height = SS;
  const bg = big.getContext('2d')!, img = bg.createImageData(SS, SS);
  for (let y = 0; y < SS; y++) img.data.set(px.subarray((SS - 1 - y) * SS * 4, (SS - y) * SS * 4), y * SS * 4);
  bg.putImageData(img, 0, 0);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  const sil = document.createElement('canvas'); sil.width = sil.height = S;
  const sg = sil.getContext('2d')!; sg.drawImage(big, 0, 0, S, S); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#07080b'; sg.fillRect(0, 0, S, S);
  const ink = Math.max(1, Math.round(d * 1.2));
  for (const [dx, dy] of [[-ink, 0], [ink, 0], [0, -ink], [0, ink], [-ink, -ink], [ink, ink], [-ink, ink], [ink, -ink]]) g.drawImage(sil, dx, dy);
  g.drawImage(big, 0, 0, S, S);
  faces.set(key, cv);
  return copy(cv, css);
}
const copy = (c: HTMLCanvasElement, css: number) => { const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; d.getContext('2d')!.drawImage(c, 0, 0); d.style.width = d.style.height = css + 'px'; return d; };

const stills = new Map<string, HTMLCanvasElement>();
/** any model as a still at full resolution (a 3/4 view framing its bounds, key + rim light, a thin ink rim), cached */
export function stillHD(renderer: THREE.WebGLRenderer, key: string, build: () => THREE.Object3D, css = 140, o: { yaw?: number; pitch?: number; zoom?: number; update?: (root: THREE.Object3D) => void } = {}): HTMLCanvasElement | null {
  const d = DPR(), S = Math.round(css * d), k = key + '|' + S;
  const hit = stills.get(k); if (hit) return copy(hit, css);
  let root: THREE.Object3D;
  try { root = build(); } catch (e) { console.warn('still', key, e); return null; }
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdce8ff, 0x302820, 1.7));
  const key1 = new THREE.DirectionalLight(0xfff0d8, 2.8); key1.position.set(-2, 3, 2.5); scene.add(key1);
  const rim = new THREE.DirectionalLight(0x8ab8ff, 2.0); rim.position.set(2.5, 1.5, -2); scene.add(rim);
  scene.add(root); o.update?.(root); root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
  const cam = new THREE.PerspectiveCamera(28, 1, r * 0.05, r * 20), yaw = o.yaw ?? 0.6, pitch = o.pitch ?? 0.32, dist = r / Math.sin(THREE.MathUtils.degToRad(14)) / (o.zoom ?? 1);
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * dist, c.y + Math.sin(pitch) * dist, c.z + Math.cos(yaw) * Math.cos(pitch) * dist); cam.lookAt(c);
  const SS = S * 2;
  const rt = new THREE.WebGLRenderTarget(SS, SS, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, samples: 4 });
  const prev = renderer.getRenderTarget(), pc = new THREE.Color(); renderer.getClearColor(pc); const pa = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
  const px = new Uint8Array(SS * SS * 4); renderer.readRenderTargetPixels(rt, 0, 0, SS, SS, px);
  renderer.setRenderTarget(prev); renderer.setClearColor(pc, pa); rt.dispose();
  const big = document.createElement('canvas'); big.width = big.height = SS;
  const bg = big.getContext('2d')!, img = bg.createImageData(SS, SS);
  for (let y = 0; y < SS; y++) img.data.set(px.subarray((SS - 1 - y) * SS * 4, (SS - y) * SS * 4), y * SS * 4);
  bg.putImageData(img, 0, 0);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high';
  const sil = document.createElement('canvas'); sil.width = sil.height = S;
  const sg = sil.getContext('2d')!; sg.drawImage(big, 0, 0, S, S); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#07080b'; sg.fillRect(0, 0, S, S);
  const ink = Math.max(1, Math.round(d * 1.3));
  for (const [dx, dy] of [[-ink, 0], [ink, 0], [0, -ink], [0, ink], [-ink, -ink], [ink, ink], [-ink, ink], [ink, -ink]]) g.drawImage(sil, dx, dy);
  g.drawImage(big, 0, 0, S, S);
  stills.set(k, cv);
  return copy(cv, css);
}

// ------------------------------------------------------------------ planet stills (save pictures with no screenshot)
let sharedR: THREE.WebGLRenderer | null = null;
const pstills = new Map<string, HTMLCanvasElement>();
/** a world as a cinematic still (its limb large in the frame, lit from the side, stars behind), w x h css px, cached */
export function planetStill(p: Planet, w: number, h: number): HTMLCanvasElement | null {
  const d = DPR(), W = Math.round(w * d), H = Math.round(h * d), key = p.seed + '|' + W + 'x' + H;
  const hit = pstills.get(key); if (hit) return copyWH(hit, w, h);
  try {
    if (!sharedR) {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
      sharedR = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
      sharedR.setPixelRatio(1); sharedR.outputColorSpace = THREE.SRGBColorSpace;
    }
    const r = sharedR; r.setSize(W, H, false); r.setClearColor(0x03050a, 1);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 60);
    const pl = planetHD(r, p, { gb: false, size: 1024, segs: 128, expo: 1.0, bump: 8 });
    pl.sun.set(-0.75, 0.42, 0.5).normalize(); pl.group.rotation.set(0.3, (p.seed % 628) / 100, 0.1); pl.update(0.016, 3);
    scene.add(pl.group);
    const n = 300, P = new Float32Array(n * 3);
    let rs = p.seed >>> 0; const rnd = () => ((rs = (Math.imul(rs ^ (rs >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) P.set([(rnd() - 0.5) * 40, (rnd() - 0.5) * 24, -20], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(P, 3));
    const sm = new THREE.PointsMaterial({ color: 0xaab4c8, size: Math.max(1, d), sizeAttenuation: false }); scene.add(new THREE.Points(sg, sm));
    cam.position.set(0, 0, 3.1); cam.lookAt(-0.55, 0.42, 0); cam.updateMatrixWorld();
    r.render(scene, cam);
    const out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d')!.drawImage(r.domElement, 0, 0);
    pl.dispose(); sg.dispose(); sm.dispose();
    pstills.set(key, out);
    return copyWH(out, w, h);
  } catch (e) { console.warn('planet still', e); return null; }
}
const copyWH = (c: HTMLCanvasElement, w: number, h: number) => { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d')!.drawImage(c, 0, 0); o.style.width = w + 'px'; o.style.height = h + 'px'; o.style.display = 'block'; return o; };
const globes = new Map<string, HTMLCanvasElement>();
/** a world as a small full globe (its air's halo round it, lit from the side), css px square, cached */
export function planetGlobe(p: Planet, css: number): HTMLCanvasElement | null {
  const d = DPR(), S = Math.round(css * d), key = p.seed + '|' + S;
  const hit = globes.get(key); if (hit) return copyWH(hit, css, css);
  try {
    planetStill(p, 8, 8); // makes the shared renderer
    const r = sharedR!; r.setSize(S, S, false); r.setClearColor(0x000000, 0);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(43, 1, 0.1, 20);
    const pl = planetHD(r, p, { gb: false, size: 1024, segs: 96, expo: 1.0, bump: 8 });
    pl.sun.set(-0.7, 0.45, 0.55).normalize(); pl.group.rotation.set(0.35, (p.seed % 628) / 100, 0.1); pl.update(0.016, 3);
    scene.add(pl.group); cam.position.set(0, 0, 3.1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    r.render(scene, cam);
    const out = document.createElement('canvas'); out.width = S; out.height = S; out.getContext('2d')!.drawImage(r.domElement, 0, 0, S, S, 0, 0, S, S);
    pl.dispose(); r.setClearColor(0x03050a, 1);
    globes.set(key, out);
    return copyWH(out, css, css);
  } catch (e) { console.warn('planet globe', e); return null; }
}
