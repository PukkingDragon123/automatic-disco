// Specimens (DESIGN.md 1, 12): the creatures as the field guide shows them. `drawing()` renders a body once, side on,
// and turns it into a stippled ink drawing (contour line, inner edges, stipple shading) with the regions' places on it
// (the HUD's wound chart, the group's medallions, the species index). `Turntable` is the live 3D specimen on its
// plate: the run's own body factory (play.ts specimenBody), a camera that walks round it under lights that walk with
// the viewer, a soft shadow on the paper, and the screen places of the parts for the call-outs.
import * as THREE from 'three';
import { specimenBody } from '../game/play';
import type { CreatureBody } from '../body';
import type { Genome } from '../sim/genome';
import { SPECIES } from '../sim/species';

type Sock = 'jaw' | 'head' | 'chest' | 'belly' | 'tail' | 'footFL' | 'footFR' | 'footHL' | 'footHR';
const idle = (face = 0) => ({ vel: new THREE.Vector3(), face, gait: 'walk' as const, ground: () => 0 });
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/** the world position of a socket (or null) */
function sockAt(b: CreatureBody, s: Sock, out: THREE.Vector3) { const o = b.socket(s); if (!o) return null; o.updateWorldMatrix(true, false); return o.getWorldPosition(out); }
/** where a region or a part sits on the body (world space) */
export function placeOf(b: CreatureBody, name: string, out: THREE.Vector3, size: number): THREE.Vector3 | null {
  const p = (s: Sock, v = _a) => sockAt(b, s, v);
  switch (name) {
    case 'head': case 'part_horns': case 'part_tusks': return p('head', out);
    case 'jaw': case 'part_jaws': return p('jaw', out) ?? p('head', out);
    case 'part_crest': { const h = p('head', out); if (h) h.y += size * 0.07; return h; }
    case 'neck': case 'part_frill': case 'part_feathers': { const h = p('head', _b), c = p('chest', _c); return h && c ? out.lerpVectors(h, c, name === 'neck' ? 0.5 : 0.35) : null; }
    case 'torso': case 'part_membranes': { const c = p('chest', _b), bl = p('belly', _c); return c && bl ? out.lerpVectors(c, bl, 0.5) : null; }
    case 'part_plates': case 'part_sail': { const c = p('chest', _b), bl = p('belly', _c); if (!c || !bl) return null; out.lerpVectors(c, bl, 0.4); out.y += size * 0.12; return out; }
    case 'tail': return p('tail', out);
    case 'part_club': { const t = p('tail', _b), bl = p('belly', _c); return t && bl ? out.copy(t).sub(bl).multiplyScalar(1.15).add(t) : null; }
    case 'legFL': case 'legFR': case 'legHL': case 'legHR': {
      const f = p(('foot' + name.slice(3)) as Sock, _b), top = p(name[3] === 'F' ? 'chest' : 'belly', _c);
      return f && top ? out.lerpVectors(f, top, 0.42) : null;
    }
    case 'part_sickle': return p('footHL', out) ?? p('footHR', out);
    default: return null;
  }
}
const REGIONS = ['head', 'neck', 'torso', 'legFL', 'legFR', 'legHL', 'legHR', 'tail'];

async function texturesReady(root: THREE.Object3D, ms = 2400) {
  const t0 = performance.now();
  const pending = () => {
    let n = 0;
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
      for (const x of m ? (Array.isArray(m) ? m : [m]) : []) { const im = x.map?.image as { width?: number; complete?: boolean } | undefined; if (x.map && (!im || (!im.width && im.complete !== true))) n++; }
    });
    return n;
  };
  while (pending() && performance.now() - t0 < ms) await new Promise((r) => setTimeout(r, 60));
}
function bodyBox(b: CreatureBody) {
  b.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(b.root, true);
  if (box.isEmpty() || !isFinite(box.min.x)) box.setFromCenterAndSize(new THREE.Vector3(0, 0.8, 0), new THREE.Vector3(1, 1.6, 3));
  return box;
}

// ------------------------------------------------------------------------------------------------ the ink drawing
export interface Drawing { url: string; w: number; h: number; anchors: Record<string, [number, number]>; aspect: number }
let R: THREE.WebGLRenderer | null = null;
function renderer() {
  if (!R) {
    const cv = document.createElement('canvas');
    R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.setClearColor(0x000000, 0);
  }
  return R;
}
const cache = new Map<string, Promise<Drawing | null>>();
const hash = (x: number, y: number) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
/** a side-on ink drawing of a body: `tone` the ink colour [r,g,b], `w` the pixel width (rendered at 2×) */
export function drawing(sp: string, g: Genome, tone: [number, number, number] = [232, 224, 204], w = 260): Promise<Drawing | null> {
  const key = `${sp}|${tone.join(',')}|${w}|${Object.keys(g).filter((k) => k.startsWith('part_') || k === 'size').map((k) => `${k}${Number(g[k]).toFixed(2)}`).join('')}`;
  let p = cache.get(key);
  if (!p) { p = make(sp, g, tone, w).catch((e) => { console.warn('[extant ui] drawing failed', sp, e); return null; }); cache.set(key, p); }
  return p;
}
async function make(sp: string, g: Genome, tone: [number, number, number], w: number): Promise<Drawing | null> {
  const b = await specimenBody(sp, g);
  try {
    b.setAge(0.55);
    const scene = new THREE.Scene();
    scene.add(b.root);
    for (let i = 0; i < 8; i++) b.drive(1 / 30, idle(0));
    await texturesReady(b.root);
    b.drive(1 / 30, idle(0));
    const box = bodyBox(b), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const len = Math.max(s.z, s.x * 0.6, 0.3), hgt = Math.max(s.y, 0.2), pad = 1.08;
    const aspect = Math.min(3.2, Math.max(1.1, (len * pad) / (hgt * pad)));
    const W = w * 2, H = Math.round(W / aspect);
    // side on from +x: the head (+z) faces left, as a field guide draws it; close enough for the near detail level
    const cam = new THREE.OrthographicCamera(-len * pad / 2, len * pad / 2, (len * pad / aspect) / 2, -(len * pad / aspect) / 2, 0.01, len * 4 + 10);
    cam.position.set(c.x + Math.max(2, len * 1.2), c.y, c.z); cam.lookAt(c); cam.updateMatrixWorld(true);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(c.x + 30, c.y + 40, c.z + 20); scene.add(key);
    const r = renderer();
    r.setPixelRatio(1); r.setSize(W, H, false);
    r.render(scene, cam);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d', { willReadFrequently: true })!;
    cx.drawImage(r.domElement, 0, 0);
    const img = cx.getImageData(0, 0, W, H), d = img.data, n = W * H;
    const A = new Float32Array(n), L = new Float32Array(n);
    for (let i = 0; i < n; i++) { A[i] = d[i * 4 + 3] / 255; L[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255; }
    const out = cx.createImageData(W, H), o = out.data;
    const at = (x: number, y: number, M: Float32Array) => M[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, a = A[i];
      if (a < 0.4) continue;
      // the contour: an outside pixel within two
      let edge = 0;
      for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5 && at(x + dx, y + dy, A) < 0.4) { edge = 1; break; }
      // inner lines: the shading's steep edges (folds, the far legs, the patterning)
      const gx = at(x + 1, y - 1, L) + 2 * at(x + 1, y, L) + at(x + 1, y + 1, L) - at(x - 1, y - 1, L) - 2 * at(x - 1, y, L) - at(x - 1, y + 1, L);
      const gy = at(x - 1, y + 1, L) + 2 * at(x, y + 1, L) + at(x + 1, y + 1, L) - at(x - 1, y - 1, L) - 2 * at(x, y - 1, L) - at(x + 1, y - 1, L);
      const inner = Math.min(1, Math.max(0, Math.hypot(gx, gy) * 1.6 - 0.35));
      // stipple: darker paint and shade take more dots
      const shade = Math.pow(1 - L[i], 1.4), dot = hash(x, y) < shade * 0.62 ? 0.9 : 0;
      const alpha = Math.max(edge, inner * 0.75, dot * 0.7, 0.07);
      const q = i * 4;
      o[q] = tone[0]; o[q + 1] = tone[1]; o[q + 2] = tone[2]; o[q + 3] = Math.round(alpha * 255 * Math.min(1, a * 1.4));
    }
    cx.putImageData(out, 0, 0);
    const anchors: Record<string, [number, number]> = {};
    const v = new THREE.Vector3();
    for (const reg of [...REGIONS, 'jaw', 'part_crest', 'part_sickle', 'part_horns', 'part_plates', 'part_club', 'part_frill', 'part_membranes', 'part_feathers']) {
      if (!placeOf(b, reg, v, len)) continue;
      v.project(cam);
      anchors[reg] = [(v.x + 1) / 2, (1 - v.y) / 2];
    }
    scene.remove(b.root);
    return { url: cv.toDataURL('image/png'), w: W, h: H, anchors, aspect };
  } finally { b.dispose(); }
}

// ------------------------------------------------------------------------------------------------ the turntable
export interface Callout { name: string; x: number; y: number; front: number }
export class Turntable {
  readonly canvas: HTMLCanvasElement;
  body: CreatureBody | null = null;
  /** the camera's walk round the specimen (rad) and its speed */
  angle = 0.9; speed = 0.22; drag = 0;
  /** the page's zoom (a Stage's z), so the canvas is drawn at the pixels it shows */
  zoom = 1;
  private r: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(24, 1, 0.05, 400);
  private rig = new THREE.Group(); private shadow: THREE.Mesh; private key: THREE.DirectionalLight;
  private ctr = new THREE.Vector3(); private size = 1; private gen = 0; private raf = 0; private last = 0; private fade = 0;
  private down: { x: number; a: number } | null = null;
  private dist = 1;
  /** the camera's height over the specimen (rad) */
  pitch = 0.2;
  /** how much room round the specimen (1 fills the frame) */
  room = 1;
  /** called once a frame after drawing (the plate's call-outs follow the parts) */
  onFrame: (() => void) | null = null;
  constructor(parent: HTMLElement, cls = 'x-turn') {
    const cv = (this.canvas = document.createElement('canvas')); cv.className = cls; parent.appendChild(cv);
    try {
      const r = (this.r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'low-power' }));
      r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
      r.setClearColor(0x000000, 0); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch { this.r = null; }
    // studio light that walks with the viewer: a warm key high on the left, a cool rim behind, a soft sky
    this.scene.add(this.cam, this.rig);
    const key = (this.key = new THREE.DirectionalLight(0xfff1dc, 2.7)); key.position.set(-3, 5, 4); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.bias = -0.0004;
    const rim = new THREE.DirectionalLight(0xb8c8e0, 1.3); rim.position.set(3, 2.5, -5);
    this.cam.add(key, rim); this.scene.add(key.target);
    this.scene.add(new THREE.HemisphereLight(0xe8e2d4, 0x5a4a34, 1.15));
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x2a1e10, opacity: 0.3 }));
    this.shadow.receiveShadow = true; this.scene.add(this.shadow);
    cv.addEventListener('pointerdown', (e) => { this.down = { x: e.clientX, a: this.angle }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (this.down) { this.angle = this.down.a - (e.clientX - this.down.x) * 0.012; this.drag = 2.5; } });
    cv.addEventListener('pointerup', () => { this.down = null; });
    const loop = (t: number) => { this.raf = requestAnimationFrame(loop); this.frame(t); };
    this.raf = requestAnimationFrame(loop);
  }
  /** show a specimen (the old one fades out) */
  async show(sp: string, g: Genome, age = 0.55): Promise<boolean> {
    const my = ++this.gen;
    const b = await specimenBody(sp, g).catch(() => null);
    if (!b || my !== this.gen || !this.r) { b?.dispose(); return false; }
    await texturesReady(b.root, 1800);
    if (my !== this.gen) { b.dispose(); return false; }
    if (this.body) { this.rig.remove(this.body.root); this.body.dispose(); }
    this.body = b; b.setAge(age);
    b.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
    this.rig.add(b.root);
    for (let i = 0; i < 6; i++) b.drive(1 / 30, idle(0));
    const box = bodyBox(b), s = box.getSize(new THREE.Vector3());
    box.getCenter(this.ctr);
    this.size = Math.max(s.x, s.y, s.z);
    this.shadow.scale.setScalar(this.size * 0.75); this.shadow.position.set(this.ctr.x, 0.002, this.ctr.z);
    const k = this.key.shadow.camera as THREE.OrthographicCamera, e = this.size * 0.8;
    k.left = -e; k.right = e; k.top = e; k.bottom = -e; k.near = 0.1; k.far = this.size * 8; k.updateProjectionMatrix();
    this.key.position.set(-this.size * 1.6, this.size * 2.6, this.size * 2); this.key.target.position.copy(this.ctr);
    this.fade = 0;
    return true;
  }
  /** the plate's call-outs: where each part is on the canvas (CSS px) and how much it faces the viewer */
  callouts(names: string[]): Callout[] {
    const b = this.body; if (!b) return [];
    const out: Callout[] = [], w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new THREE.Vector3(), dir = new THREE.Vector3();
    this.cam.getWorldDirection(dir);
    for (const n of names) {
      if (!placeOf(b, n, v, this.size)) continue;
      const depth = v.clone().sub(this.ctr).dot(dir) / (this.size * 0.5);
      v.project(this.cam);
      out.push({ name: n, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, front: Math.max(0, Math.min(1, 0.75 - depth)) });
    }
    return out;
  }
  private frame(t: number) {
    const dt = Math.min(0.05, this.last ? (t - this.last) / 1000 : 0.016); this.last = t;
    const r = this.r; if (!r || !this.canvas.isConnected) return;
    const cv = this.canvas, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const pr = Math.min(2, Math.min(1.5, devicePixelRatio || 1) * this.zoom);
    if (cv.width !== Math.round(w * pr) || cv.height !== Math.round(h * pr)) { r.setPixelRatio(pr); r.setSize(w, h, false); }
    this.drag = Math.max(0, this.drag - dt);
    if (!this.down && this.drag <= 0) this.angle += this.speed * dt;
    this.fade = Math.min(1, this.fade + dt * 1.6);
    const b = this.body;
    if (b) b.drive(dt, idle(0));
    // the camera walks round the centre at a fixed pitch; the specimen fills the frame
    this.cam.aspect = w / h;
    const fit = this.size * 0.5 / Math.tan((this.cam.fov * Math.PI) / 360) * 1.02 * this.room / Math.min(1, this.cam.aspect * 0.62);
    this.dist = fit;
    const cp = Math.cos(this.pitch);
    this.cam.position.set(this.ctr.x + Math.sin(this.angle) * cp * fit, this.ctr.y + Math.sin(this.pitch) * fit + this.size * 0.05, this.ctr.z + Math.cos(this.angle) * cp * fit);
    this.cam.lookAt(this.ctr.x, this.ctr.y - this.size * 0.04, this.ctr.z);
    this.cam.near = Math.max(0.02, fit * 0.05); this.cam.far = fit * 6; this.cam.updateProjectionMatrix();
    cv.style.opacity = String(this.fade);
    r.render(this.scene, this.cam);
    this.onFrame?.();
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.gen++;
    if (this.body) { this.body.dispose(); this.body = null; }
    this.shadow.geometry.dispose(); (this.shadow.material as THREE.Material).dispose();
    this.r?.dispose(); this.r?.forceContextLoss(); this.r = null;
    this.canvas.remove();
  }
}
/** a short label for a part */
export const PART_NAME: Record<string, [string, string]> = {
  part_crest: ['crest', 'flushes with colour in display'], part_sickle: ['sickle claw', 'the killing claw of each foot'], part_feathers: ['quill mane', 'raised in threat'],
  part_horns: ['brow horns', 'for the charge and the duel'], part_plates: ['osteoderms', 'bone plates set in the hide'], part_club: ['tail club', 'a swing breaks bone'],
  part_frill: ['neck frill', 'flared to look larger'], part_membranes: ['gliding skin', 'stretched between the limbs'], part_jaws: ['jaws', ''], part_sail: ['sail', ''], part_tusks: ['tusks', ''],
};
export const partsOf = (sp: string) => SPECIES[sp]?.parts.filter((p) => PART_NAME['part_' + p]).map((p) => 'part_' + p) ?? [];
