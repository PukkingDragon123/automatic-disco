// A small PBR stage for the title's 3D UI elements (the mechanical wordmark and the nav icons): one shared offscreen
// WebGLRenderer with a studio environment (reflections on metal), physically based materials painted from the
// MATERIAL LIBRARY (matPixels at HD, linear-filtered with mipmaps here so small renders stay clean), a warm key, a
// cool rim and a soft fill. Each LiveView owns a scene + camera + a 2D canvas in the DOM at device resolution; the
// stage renders it and copies the frame across (alpha kept), only while it is visible and something moves.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { matPixels, matInfo } from '../../gfx/mat';
import { onFrame } from '../kit/juice';
import { DPR, onUiZoom } from './pview';

let R: THREE.WebGLRenderer | null = null, ENV: THREE.Texture | null = null, dead = false;
export function stage(): THREE.WebGLRenderer | null {
  if (R || dead) return R;
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    R.setPixelRatio(1); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    R.setClearColor(0x000000, 0);
    const pm = new THREE.PMREMGenerator(R); ENV = pm.fromScene(new RoomEnvironment(), 0.035).texture; pm.dispose();
  } catch (e) { console.warn('title stage: no WebGL', e); dead = true; R = null; }
  return R;
}
export function envMap() { stage(); return ENV; }

// ------------------------------------------------------------------ library textures for PBR
const texes = new Map<string, THREE.Texture>();
/** a library material as a colour map (sRGB, mipmapped, repeating), `rep` repeats per metre on top of its own size */
export function libTex(name: string, hd: 1 | 2 | 4 = 2): THREE.Texture {
  const k = name + '|' + hd; const hit = texes.get(k); if (hit) return hit;
  const p = matPixels(name, hd);
  const data = new Uint8Array(p.w * p.h * 4); data.set(p.data as ArrayLike<number>);
  const t = new THREE.DataTexture(data, p.w, p.h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.flipY = false;
  t.needsUpdate = true;
  texes.set(k, t); return t;
}
/** metres covered by one repeat of a library material */
export function libSize(name: string): [number, number] { const i = matInfo(name) as { mw?: number; mh?: number } | null; return [i?.mw ?? 1, i?.mh ?? 1]; }
export interface PbrOpts { tex?: string; hd?: 1 | 2 | 4; color?: number; metal?: number; rough?: number; emissive?: number; emissiveK?: number; scale?: number; env?: number; side?: THREE.Side; opacity?: number }
const mats = new Map<string, THREE.MeshStandardMaterial>();
/** a physically based material from a library texture (box-projected by the geometry's own uvs x scale) */
export function pbr(o: PbrOpts): THREE.MeshStandardMaterial {
  const key = JSON.stringify(o); const hit = mats.get(key); if (hit) return hit;
  let map: THREE.Texture | null = null;
  if (o.tex) { map = libTex(o.tex, o.hd ?? 2).clone(); map.needsUpdate = true; const s = o.scale ?? 1; map.repeat.set(s, s); }
  const m = new THREE.MeshStandardMaterial({
    map, color: o.color ?? 0xffffff, metalness: o.metal ?? 0.8, roughness: o.rough ?? 0.4, envMap: envMap(), envMapIntensity: o.env ?? 1,
    emissive: new THREE.Color(o.emissive ?? 0x000000).multiplyScalar(o.emissiveK ?? 1), side: o.side ?? THREE.FrontSide,
    transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1,
  });
  mats.set(key, m); return m;
}
export const PBR = {
  steel: (s = 2) => pbr({ tex: 'metal_brushed', metal: 0.9, rough: 0.34, scale: s }),
  machined: (s = 2) => pbr({ tex: 'metal_machined', metal: 0.95, rough: 0.28, scale: s }),
  dark: (s = 2) => pbr({ tex: 'metal_dark', metal: 0.85, rough: 0.45, scale: s }),
  gun: (s = 2) => pbr({ tex: 'metal_anodised_grey', metal: 0.8, rough: 0.42, scale: s }),
  brass: (s = 2) => pbr({ tex: 'metal_brass', metal: 1, rough: 0.3, scale: s, color: 0xffe6b0 }),
  copper: () => pbr({ color: 0xd8835a, metal: 1, rough: 0.32 }),
  chrome: () => pbr({ color: 0xf0f2f4, metal: 1, rough: 0.12 }),
  hull: (s = 1) => pbr({ tex: 'panel_hull_white', metal: 0.15, rough: 0.55, scale: s }),
  orange: () => pbr({ tex: 'enamel_red', color: 0xffb080, metal: 0.1, rough: 0.45, scale: 2 }),
  red: () => pbr({ tex: 'enamel_red', metal: 0.1, rough: 0.4, scale: 2 }),
  rubber: () => pbr({ tex: 'rubber_seal', metal: 0, rough: 0.85, scale: 2 }),
  leather: () => pbr({ tex: 'leather_brown', metal: 0, rough: 0.7, scale: 1.5 }),
  glass: () => pbr({ tex: 'glass_dark', color: 0x9ab8c8, metal: 0.2, rough: 0.05, env: 1.6 }),
  lamp: (c: number, k = 2) => pbr({ color: c, metal: 0, rough: 0.3, emissive: c, emissiveK: k }),
};

// ------------------------------------------------------------------ lights
export function studio(scene: THREE.Scene, o: { key?: number; rim?: number; fill?: number } = {}) {
  scene.environment = envMap();
  const key = new THREE.DirectionalLight(0xfff0dc, o.key ?? 2.4); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8ab8ff, o.rim ?? 2.6); rim.position.set(4, 2.5, -4); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffa860, o.fill ?? 0.7); fill.position.set(1, -3, 3); scene.add(fill);
  scene.add(new THREE.HemisphereLight(0x9ab0d0, 0x2a2018, 0.35));
}

// ------------------------------------------------------------------ a live view in the DOM
export class LiveView {
  readonly cv: HTMLCanvasElement; readonly scene = new THREE.Scene(); readonly cam: THREE.PerspectiveCamera;
  readonly g: CanvasRenderingContext2D;
  /** set true while something moves (else the last frame stays) */
  live = true;
  private stop: () => void; private unzoom: () => void; private dead = false; private acc = 0; private seen = 0; private vis = true;
  t = 0;
  onUpdate: ((dt: number, t: number) => void) | null = null;
  constructor(readonly w: number, readonly h: number, o: { fov?: number; fps?: number } = {}) {
    const d = DPR();
    this.cv = document.createElement('canvas'); this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d);
    this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px'; this.cv.style.display = 'block';
    this.g = this.cv.getContext('2d')!;
    this.cam = new THREE.PerspectiveCamera(o.fov ?? 24, w / h, 0.05, 200);
    const fps = o.fps ?? 30;
    // a resize to another UI step (or another screen) redraws at the new resolution, same css size
    this.unzoom = onUiZoom(() => this.resize());
    this.stop = onFrame((dt) => {
      if (this.dead) return false;
      this.t += dt;
      this.seen -= dt;
      if (this.seen <= 0) { this.seen = 0.5; if (!this.cv.isConnected) { this.vis = false; } else { const r = this.cv.getBoundingClientRect(); this.vis = r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(this.cv).visibility !== 'hidden'; } }
      this.onUpdate?.(dt, this.t);
      if (!this.vis || !this.live) return true;
      this.acc += dt; if (this.acc < 1 / fps) return true; this.acc = 0;
      this.draw();
      return true;
    });
  }
  /** repaint at the current drawing resolution (DPR x UI zoom), keeping the css size */
  resize() {
    const d = DPR(), W = Math.round(this.w * d), H = Math.round(this.h * d);
    if (W === this.cv.width && H === this.cv.height) return;
    this.cv.width = W; this.cv.height = H; this.draw();
  }
  draw() {
    const r = stage(); if (!r) return;
    const W = this.cv.width, H = this.cv.height, c = r.domElement;
    if (c.width < W || c.height < H) r.setSize(Math.max(c.width, W), Math.max(c.height, H), false);
    r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.setScissorTest(true);
    r.setClearColor(0x000000, 0); r.clear();
    r.render(this.scene, this.cam);
    r.setScissorTest(false);
    this.g.clearRect(0, 0, W, H);
    this.g.drawImage(c, 0, c.height - H, W, H, 0, 0, W, H);
  }
  dispose() {
    this.dead = true; this.stop(); this.unzoom();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry?.dispose(); });
    this.cv.remove();
  }
}

// ------------------------------------------------------------------ flat parts: panels, keys, sliders
const shots = new Map<string, HTMLCanvasElement>();
/** a flat UI part modelled in css px (x right, y down, its face plane at z 0) rendered once at the drawing
 *  resolution (DPR) with `pad` css px around it for bevels and shadow; `frames` renders stack vertically, `setFrame(i)`
 *  changes the scene between them (a key's idle / hot / down / on / off). Cached by key and resolution. */
export function flatShot(key: string, w: number, h: number, pad: number, build: () => THREE.Group, o: { frames?: number; setFrame?: (i: number) => void } = {}): HTMLCanvasElement | null {
  const k = DPR(), ck = `${key}|${w}x${h}|${pad}|${k}`;
  const hit = shots.get(ck); if (hit) return hit;
  const r = stage(); if (!r) return null;
  const W = Math.round((w + pad * 2) * k), H = Math.round((h + pad * 2) * k), F = o.frames ?? 1;
  const scene = new THREE.Scene(); scene.environment = envMap();
  const key1 = new THREE.DirectionalLight(0xfff0dc, 2.2); key1.position.set(-0.5, 0.8, 1); scene.add(key1);
  const rim = new THREE.DirectionalLight(0x9ac0ff, 1.2); rim.position.set(0.7, -0.4, 0.6); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xb0c0d8, 0x30281c, 0.5));
  scene.add(build());
  const cam = new THREE.OrthographicCamera(-pad, w + pad, pad, -(h + pad), -500, 500);
  // a hair of obliquity so bevels and lips catch the light; the camera sits on its own view axis through the origin
  // so the face plane stays registered with the DOM box
  cam.rotation.set(0.04, -0.05, 0); cam.position.set(0, 0, 200).applyEuler(cam.rotation);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const c = r.domElement;
  if (c.width < W || c.height < H) r.setSize(Math.max(c.width, W), Math.max(c.height, H), false);
  const out = document.createElement('canvas'); out.width = W; out.height = H * F;
  const g = out.getContext('2d')!;
  for (let f = 0; f < F; f++) {
    o.setFrame?.(f);
    r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.setScissorTest(true); r.setClearColor(0x000000, 0); r.clear();
    r.render(scene, cam); r.setScissorTest(false);
    g.drawImage(c, 0, c.height - H, W, H, 0, f * H, W, H);
  }
  scene.traverse((m) => { const me = m as THREE.Mesh; if (me.isMesh) me.geometry.dispose(); });
  shots.set(ck, out); if (shots.size > 90) shots.delete(shots.keys().next().value as string);
  return out;
}
