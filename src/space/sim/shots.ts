// SHIP TYCOON v8 · pictures for the UI, all rendered from the 3D scene (never painted): a ROOM SHOT (the hub's own
// scene through a small camera framed on one deck: the room card's live camera feed, tone-mapped by hand since a
// render target skips the post pass) and CREW FACES (each person's own rig, head and shoulders, lit from the upper
// left, an ink rim round the silhouette, cached per size). Both use the hub's renderer and restore its state.
import * as THREE from 'three';
import { ROOMS, roomCam, type RoomId } from '../base/layout';
import { buildCrewModel } from '../../limbo/human/model';
import type { CrewId } from '../crew/roster';
import { secCentre } from './looks';
import type { SecId } from './data';

const dpr = () => Math.max(1, Math.min(3, devicePixelRatio || 1));
let rtF: THREE.WebGLRenderTarget | null = null;
const cam = new THREE.PerspectiveCamera(30, 2, 0.1, 400);
/** render the deck into a canvas (css w x h, drawn at the screen's resolution times zoom) */
export function roomShot(r: THREE.WebGLRenderer, scene: THREE.Scene, id: SecId, cv: HTMLCanvasElement, w: number, h: number, zoom = 1) {
  const k = Math.min(2, dpr() * zoom), W = Math.round(w * k), H = Math.round(h * k);
  if (!rtF || rtF.width !== W || rtF.height !== H) { rtF?.dispose(); rtF = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true, samples: 4 }); }
  // the room close-up, tightened to the card's wide frame; the corridor from above its middle
  if (id === 'corridor') { cam.position.set(-6, 9, -4); cam.lookAt(0, 0.4, -1); cam.fov = 36; }
  else {
    const c = roomCam(id as RoomId), R = ROOMS[id as RoomId], look = c.look.clone();
    const dir = c.pos.clone().sub(look).normalize(), size = Math.max(R.x1 - R.x0, R.z1 - R.z0);
    // aim a little left of the room's middle and pull back (the close-up's own look sits right of it)
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    look.addScaledVector(right, 0.9).add(new THREE.Vector3(0, -0.5, 0));
    cam.position.copy(look).addScaledVector(dir, size * 1.7 + 2); cam.lookAt(look); cam.fov = 34;
    void secCentre;
  }
  cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const prev = r.getRenderTarget(), pc = new THREE.Color(); r.getClearColor(pc); const pa = r.getClearAlpha();
  const bg = scene.background; scene.background = new THREE.Color(0x05070c);
  r.setRenderTarget(rtF); r.setClearColor(0x05070c, 1); r.clear(); r.render(scene, cam);
  const buf = new Uint16Array(W * H * 4);
  try { r.readRenderTargetPixels(rtF, 0, 0, W, H, buf); } catch (e) { console.warn('room shot', e); }
  r.setRenderTarget(prev); r.setClearColor(pc, pa); scene.background = bg;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const g = cv.getContext('2d')!, img = g.createImageData(W, H), d = img.data, f = THREE.DataUtils.fromHalfFloat;
  // filmic tone map and sRGB, a little lift in the shadows, flipped upright
  const tm = (v: number) => { const x = Math.max(0, v * 1.35); const c = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return Math.round(255 * Math.pow(Math.min(1, c), 1 / 2.2)); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = ((H - 1 - y) * W + x) * 4, o = (y * W + x) * 4;
    d[o] = tm(f(buf[i])); d[o + 1] = tm(f(buf[i + 1])); d[o + 2] = tm(f(buf[i + 2])); d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
export function disposeShots() { rtF?.dispose(); rtF = null; }

// ------------------------------------------------------------------ faces
const faces = new Map<string, HTMLCanvasElement>();
let faceZ = 1;
/** the UI's zoom (faces are drawn at css size x zoom x device ratio, so they stay sharp at 1920 and 2560) */
export function setFaceZoom(z: number) { faceZ = Math.max(1, z); }
const queue: (() => void)[] = [];
let busy = false;
/** a crew member's face (css px square); returns a canvas at once and paints it when its turn comes (one rig a frame) */
export function crewFace(r: THREE.WebGLRenderer, id: CrewId, css: number, o: { grey?: boolean } = {}): HTMLCanvasElement {
  // one large render per person (the rig is built once), scaled down for every size it is shown at
  const out = document.createElement('canvas'); out.style.width = out.style.height = css + 'px'; out.className = 'ty8-face';
  const px = Math.round(css * faceZ * Math.max(1, dpr()));
  const blit = (src: HTMLCanvasElement) => {
    out.width = out.height = px;
    const g = out.getContext('2d')!; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (o.grey) g.filter = 'grayscale(1) brightness(0.62)';
    g.drawImage(src, 0, 0, px, px);
  };
  const hit = faces.get(id);
  if (hit) { blit(hit); return out; }
  out.width = out.height = 4;
  queue.push(() => { let c = faces.get(id); if (!c) { c = paintFace(r, id, 128, false); faces.set(id, c); } blit(c); });
  if (!busy) pump();
  return out;
}
function pump() {
  busy = true;
  const f = queue.shift(); if (!f) { busy = false; return; }
  try { f(); } catch (e) { console.warn('crew face', e); }
  requestAnimationFrame(pump);
}
function paintFace(R: THREE.WebGLRenderer, id: CrewId, css: number, grey: boolean): HTMLCanvasElement {
  const S = Math.round(Math.min(320, css * Math.max(1.5, dpr())));
  const model = buildCrewModel(id, { scale: 1 });
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff2e0, 0x40362c, 2.2));
  const key = new THREE.DirectionalLight(0xfff0d8, 3.4); key.position.set(-1.5, 2.2, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9ab8ff, 2.0); rim.position.set(2, 1, -2); scene.add(rim);
  scene.add(model.root);
  model.rig.setExpression('neutral');
  for (let i = 0; i < 4; i++) model.update(0.016, { speed: 0 } as never);
  model.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model.root), top = box.max.y;
  const c = new THREE.PerspectiveCamera(22, 1, 0.05, 20), yaw = 0.42;
  c.position.set(Math.sin(yaw) * 1.6, top - 0.2, Math.cos(yaw) * 1.6); c.lookAt(0, top - 0.25, 0);
  const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, samples: 4 });
  const prev = R.getRenderTarget(), pc = new THREE.Color(); R.getClearColor(pc); const pa = R.getClearAlpha();
  R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, c);
  const px = new Uint8Array(S * S * 4); R.readRenderTargetPixels(rt, 0, 0, S, S, px);
  R.setRenderTarget(prev); R.setClearColor(pc, pa); rt.dispose();
  model.dispose();
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d')!, img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = ((S - 1 - y) * S + x) * 4, o = (y * S + x) * 4;
    let rr = px[i], gg = px[i + 1], bb = px[i + 2];
    if (grey) { const l = (rr * 0.3 + gg * 0.59 + bb * 0.11) * 0.62; rr = gg = bb = l; }
    img.data[o] = rr; img.data[o + 1] = gg; img.data[o + 2] = bb; img.data[o + 3] = px[i + 3] > 40 ? 255 : 0;
  }
  // the ink rim, one device px (two on a large face)
  const al = (x: number, y: number) => x >= 0 && y >= 0 && x < S && y < S && img.data[(y * S + x) * 4 + 3] > 0;
  const rimW = S > 90 ? 2 : 1, edge: number[] = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (!al(x, y)) { let n = false; for (let d = 1; d <= rimW && !n; d++) n = al(x + d, y) || al(x - d, y) || al(x, y + d) || al(x, y - d); if (n) edge.push(y * S + x); }
  for (const i of edge) { img.data[i * 4] = 8; img.data[i * 4 + 1] = 9; img.data[i * 4 + 2] = 12; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  return cv;
}
