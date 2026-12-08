// FLOATING HOLO-MONITORS (src/scenes): real panels hung in the 3D lab, each a riveted bezel on a ceiling stalk with a
// pixel-art screen (a canvas drawn at low resolution, nearest filtered, so the texels show), a soft additive halo and
// a projector beam. They flicker in, bob, and tilt toward the camera. Every one carries visual data: the painters
// below draw gene bars, odds charts, rings, graphs, a wireframe body scan of the real beast mesh, icon rows.
//   const m = new Monitor(stage, { w, h, px, title, serial, col }); m.paint = (g, W, H, t) => { ... }; m.show(delay)
import * as THREE from 'three';
import { gbuf, GN_DECL, F_EMIT } from '../gfx/gbuf';
import type { Stage } from './stage';

export type G2 = CanvasRenderingContext2D;
export const NUM = "11px 'OW Num', monospace", SUB = "15px 'OW Sub', monospace", HEAD = "27px 'OW Sub', monospace", TXT = "9px 'OW Text', monospace";
export const C = { ink: '#05080a', bg: '#08151a', grid: '#10303a', teal: '#5ef0d0', cyan: '#8fe8ff', amber: '#ffc860', red: '#ff6a50', green: '#9cf070', dim: '#3a7a80', cream: '#e8f4e8', violet: '#c8a0ff' };
const HALO_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const HALO_F = GN_DECL + `uniform vec3 uCol; uniform float uK; varying vec2 vUv;
void main(){ vec2 d = abs(vUv - 0.5) * 2.0; float e = max(d.x, d.y); float a = smoothstep(1.0, 0.55, e) * (1.0 - smoothstep(0.55, 0.0, e) * 0.6) * uK;
  gl_FragColor = vec4(uCol * a, a); gNormal = vec4(0.0); }`;
const BEAM_F = GN_DECL + `uniform vec3 uCol; uniform float uK, uT; varying vec2 vUv;
void main(){ float a = pow(vUv.y, 1.5) * (0.6 + 0.4 * sin(vUv.y * 40.0 - uT * 6.0)) * uK * 0.35; gl_FragColor = vec4(uCol * a, a); gNormal = vec4(0.0); }`;

let fontsReady = false;
export function loadFonts(): Promise<void> {
  if (fontsReady) return Promise.resolve();
  const f = (document as unknown as { fonts?: FontFaceSet }).fonts;
  if (!f) return Promise.resolve();
  return Promise.all([NUM, SUB, HEAD, TXT].map((s) => f.load(s).catch(() => []))).then(() => { fontsReady = true; });
}

export interface MonOpts { w: number; h: number; px: number; title: string; serial?: string; col?: string; stalk?: number }
export class Monitor {
  readonly root = new THREE.Group(); readonly body = new THREE.Group();
  readonly cv: HTMLCanvasElement; readonly g: G2; readonly W: number; readonly H: number;
  private tex: THREE.CanvasTexture; private scr: THREE.MeshBasicMaterial; private halo: THREE.ShaderMaterial; private beam: THREE.ShaderMaterial;
  paint: ((g: G2, W: number, H: number, t: number) => void) | null = null;
  title: string; serial: string; col: string;
  /** 0 hidden .. 1 on; the flicker runs while it rises */
  private on = 0; private goal = 0; private delay = 0; private t = 0; private acc = 0;
  /** how far it turns to face the camera (0 fixed, 1 billboard) */
  face = 0.65; baseYaw = 0; bob = 0.03;
  constructor(readonly st: Stage, o: MonOpts) {
    this.title = o.title; this.serial = o.serial ?? ''; this.col = o.col ?? C.teal;
    this.W = o.px; this.H = Math.round((o.px * o.h) / o.w);
    const cv = this.cv = document.createElement('canvas'); cv.width = this.W; cv.height = this.H;
    this.g = cv.getContext('2d')!; this.g.imageSmoothingEnabled = false;
    const tex = this.tex = st.own(new THREE.CanvasTexture(cv)); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false;
    this.scr = st.own(gbuf(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), F_EMIT));
    const screen = new THREE.Mesh(st.own(new THREE.PlaneGeometry(o.w, o.h)), this.scr); screen.position.z = 0.032;
    // the bezel: a dark steel frame, corner bolts, a cable gland at the top, two side lamps
    const steel = st.own(gbuf(new THREE.MeshLambertMaterial({ color: 0x2a3034 }), 1)), dark = st.own(gbuf(new THREE.MeshLambertMaterial({ color: 0x14181a }), 1));
    const lampM = st.own(gbuf(new THREE.MeshBasicMaterial({ color: new THREE.Color(this.col).multiplyScalar(1.6), toneMapped: false }), F_EMIT));
    const t = 0.05, bx = st.own(new THREE.BoxGeometry(1, 1, 1));
    const add = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => { const b = new THREE.Mesh(bx, m); b.scale.set(w, h, d); b.position.set(x, y, z); this.body.add(b); return b; };
    add(dark, o.w + 0.02, o.h + 0.02, 0.05, 0, 0, 0);
    add(steel, o.w + t * 2, t, 0.08, 0, o.h / 2 + t / 2, 0.01); add(steel, o.w + t * 2, t * 1.6, 0.08, 0, -o.h / 2 - t * 0.8, 0.01);
    add(steel, t, o.h, 0.08, -o.w / 2 - t / 2, 0, 0.01); add(steel, t, o.h, 0.08, o.w / 2 + t / 2, 0, 0.01);
    for (const sx of [-1, 1]) { add(lampM, 0.03, 0.03, 0.02, sx * (o.w / 2 - 0.06), -o.h / 2 - t * 0.8, 0.06); for (const sy of [-1, 1]) add(dark, 0.025, 0.025, 0.02, sx * (o.w / 2 + t / 2), sy * (o.h / 2 + t / 2), 0.055); }
    add(dark, 0.12, 0.06, 0.1, 0, o.h / 2 + t + 0.03, -0.01);
    this.body.add(screen);
    // the halo and the projector beam (additive, no ink)
    const col = new THREE.Color(this.col);
    this.halo = st.own(new THREE.ShaderMaterial({ uniforms: { uCol: { value: col }, uK: { value: 0 } }, vertexShader: HALO_V, fragmentShader: HALO_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const halo = new THREE.Mesh(st.own(new THREE.PlaneGeometry(o.w * 1.5, o.h * 1.6)), this.halo); halo.position.z = -0.04; this.body.add(halo);
    this.beam = st.own(new THREE.ShaderMaterial({ uniforms: { uCol: { value: col }, uK: { value: 0 }, uT: { value: 0 } }, vertexShader: HALO_V, fragmentShader: BEAM_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const stalk = o.stalk ?? 0;
    if (stalk > 0) {
      const rod = new THREE.Mesh(st.own(new THREE.CylinderGeometry(0.018, 0.018, stalk, 6)), steel); rod.position.y = o.h / 2 + t + stalk / 2; this.root.add(rod);
    } else {
      const bm = new THREE.Mesh(st.own(new THREE.ConeGeometry(o.w * 0.42, 1.4, 4, 1, true)), this.beam); bm.position.y = -o.h / 2 - 0.75; bm.rotation.y = Math.PI / 4; this.root.add(bm);
      const em = new THREE.Mesh(st.own(new THREE.CylinderGeometry(0.06, 0.09, 0.05, 8)), steel); em.position.y = -o.h / 2 - 1.45; this.root.add(em);
    }
    this.root.add(this.body);
    this.root.visible = false;
    st.scene.add(this.root);
  }
  at(x: number, y: number, z: number, yaw = 0) { this.root.position.set(x, y, z); this.baseYaw = yaw; return this; }
  show(delay = 0) { this.goal = 1; this.delay = delay; this.root.visible = true; return this; }
  hide() { this.goal = 0; return this; }
  get shown() { return this.goal > 0; }
  /** redraw now (also at ~12 Hz while shown) */
  redraw() { const g = this.g; g.save(); try { this.paint?.(g, this.W, this.H, this.t); } catch (e) { console.warn('monitor', this.title, e); } g.restore(); this.tex.needsUpdate = true; }
  update(dt: number) {
    if (this.delay > 0) { this.delay -= dt; return; }
    this.t += dt;
    this.on += (this.goal - this.on) * Math.min(1, dt * (this.goal ? 5 : 8));
    if (this.goal === 0 && this.on < 0.02) { this.root.visible = false; return; }
    // the flicker as it powers up: a few dropouts, then steady
    const fl = this.on < 0.97 ? (Math.sin(this.t * 63) > 0.2 ? 1 : 0.25) : 1 - (Math.sin(this.t * 7.3) > 0.985 ? 0.35 : 0);
    const k = this.on * fl;
    this.scr.color.setScalar(0.25 + 0.75 * k);
    this.halo.uniforms.uK.value = 0.32 * k; this.beam.uniforms.uK.value = k; this.beam.uniforms.uT.value = this.t;
    this.body.scale.set(1, Math.max(0.02, Math.min(1, this.on * 1.15)), 1);
    this.body.position.y = Math.sin(this.t * 1.3 + this.root.position.x) * this.bob;
    // tilt toward the camera (yaw partly, a little pitch)
    const cam = this.st.camera.position, p = this.root.position;
    const yawTo = Math.atan2(cam.x - p.x, cam.z - p.z);
    let dy = yawTo - this.baseYaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    const pitch = Math.atan2(cam.y - p.y, Math.hypot(cam.x - p.x, cam.z - p.z));
    this.body.rotation.set(-pitch * 0.5 * this.face, this.baseYaw + dy * this.face, Math.sin(this.t * 0.9) * 0.01, 'YXZ');
    this.acc += dt;
    if (this.acc > 1 / 12) { this.acc = 0; this.redraw(); }
  }
}

// ================================================================================================= painters
/** the screen's ground: a dark field, a faint grid, scanlines, the title strip, corner brackets */
export function chrome(g: G2, W: number, H: number, title: string, serial: string, col: string, t: number) {
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = C.grid;
  for (let x = 0; x < W; x += 16) g.fillRect(x, 18, 1, H - 18);
  for (let y = 18; y < H; y += 16) g.fillRect(0, y, W, 1);
  g.fillStyle = col; g.globalAlpha = 0.9; g.fillRect(0, 0, W, 16); g.globalAlpha = 1;
  g.fillStyle = C.ink; g.fillRect(0, 16, W, 1);
  txt(g, title, 4, 12, C.ink, NUM);
  if (serial) txt(g, serial, W - 4 - g.measureText(serial).width, 12, C.ink, NUM);
  if (Math.sin(t * 5) > 0) { g.fillStyle = C.ink; g.fillRect(W - 8 - (serial ? g.measureText(serial).width + 6 : 0), 6, 4, 4); }
  g.fillStyle = col;
  for (const [x, y, sx, sy] of [[1, 19, 1, 1], [W - 2, 19, -1, 1], [1, H - 2, 1, -1], [W - 2, H - 2, -1, -1]]) { g.fillRect(x, y, 8 * sx, sy); g.fillRect(x, y, sx, 8 * sy); }
}
/** scanlines and the rolling band over the finished screen */
export function scan(g: G2, W: number, H: number, t: number) {
  g.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
  const by = ((t * 40) % (H + 30)) - 15; g.fillStyle = 'rgba(160,255,230,0.05)'; g.fillRect(0, by, W, 10);
}
export function txt(g: G2, s: string, x: number, y: number, col: string, font = NUM) { g.font = font; g.fillStyle = col; g.fillText(s, Math.round(x), Math.round(y)); }
export function tw(g: G2, s: string, font = NUM) { g.font = font; return g.measureText(s).width; }
/** a segmented bar (pixel cells) */
export function cells(g: G2, x: number, y: number, w: number, h: number, k: number, col: string, n = Math.max(4, Math.floor(w / 5))) {
  const cw = w / n;
  for (let i = 0; i < n; i++) { g.fillStyle = (i + 0.5) / n <= k ? col : '#14262a'; g.fillRect(Math.round(x + i * cw), y, Math.max(1, Math.round(cw) - 1), h); }
}
/** stacked shares across a bar: [{p, col, label}] */
export function stack(g: G2, x: number, y: number, w: number, h: number, parts: { p: number; col: string; label?: string }[]) {
  let cx = x;
  g.fillStyle = C.ink; g.fillRect(x - 1, y - 1, w + 2, h + 2);
  for (const pt of parts) {
    const pw = Math.max(1, Math.round(pt.p * w)); g.fillStyle = pt.col; g.fillRect(cx, y, Math.min(pw, x + w - cx), h);
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(cx, y, Math.min(pw, x + w - cx), 1);
    g.fillStyle = C.ink; g.fillRect(cx + pw - 1, y, 1, h);
    if (pt.label && pw > tw(g, pt.label) + 4) txt(g, pt.label, cx + 2, y + h - 2, C.ink);
    cx += pw;
  }
}
/** a ring chart */
export function ring(g: G2, cx: number, cy: number, r: number, th: number, parts: { p: number; col: string }[], spin = 0) {
  let a = -Math.PI / 2 + spin;
  g.lineWidth = th; g.lineCap = 'butt';
  g.strokeStyle = '#14262a'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  for (const p of parts) { if (p.p <= 0) continue; g.strokeStyle = p.col; g.beginPath(); g.arc(cx, cy, r, a, a + p.p * Math.PI * 2 - 0.04); g.stroke(); a += p.p * Math.PI * 2; }
}
/** a line graph of values 0..1 with a filled area */
export function graph(g: G2, x: number, y: number, w: number, h: number, vs: number[], col: string, fill = true) {
  if (vs.length < 2) return;
  g.fillStyle = '#0c1e22'; g.fillRect(x, y, w, h);
  g.fillStyle = C.grid; for (let i = 1; i < 4; i++) g.fillRect(x, y + Math.round((h * i) / 4), w, 1);
  const px = (i: number) => x + (i / (vs.length - 1)) * w, py = (v: number) => y + h - Math.max(0, Math.min(1, v)) * h;
  if (fill) { g.globalAlpha = 0.25; g.fillStyle = col; g.beginPath(); g.moveTo(x, y + h); vs.forEach((v, i) => g.lineTo(px(i), py(v))); g.lineTo(x + w, y + h); g.fill(); g.globalAlpha = 1; }
  g.fillStyle = col;
  for (let i = 0; i < vs.length - 1; i++) { const n = Math.ceil(px(i + 1) - px(i)) + 1; for (let k = 0; k < n; k++) { const u = k / n; g.fillRect(Math.round(px(i) + (px(i + 1) - px(i)) * u), Math.round(py(vs[i] + (vs[i + 1] - vs[i]) * u)), 2, 2); } }
}
/** draw an icon element (a canvas, or an image once it has loaded) at whole-pixel scale */
export function icon(g: G2, el: HTMLElement | null | undefined, x: number, y: number, s: number) {
  if (!el) return;
  const im = el as HTMLCanvasElement | HTMLImageElement;
  if (im instanceof HTMLImageElement && !im.complete) return;
  try { g.drawImage(im, Math.round(x), Math.round(y), s, s); } catch { /* not ready */ }
}

/** a wireframe body scan of a real mesh (its bind-pose triangles), turned on a turntable, a scan line sweeping */
export class Scan {
  private e: Float32Array; private n = 0; private min = new THREE.Vector3(); private max = new THREE.Vector3();
  constructor(geo: THREE.BufferGeometry, maxEdges = 2600) {
    const pos = geo.attributes.position as THREE.BufferAttribute, idx = geo.index;
    const tri = idx ? idx.count / 3 : pos.count / 3, step = Math.max(1, Math.ceil((tri * 2) / maxEdges));
    const out: number[] = []; geo.computeBoundingBox(); this.min.copy(geo.boundingBox!.min); this.max.copy(geo.boundingBox!.max);
    const v = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (let t = 0; t < tri; t += step) {
      const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      out.push(...v(a), ...v(b), ...v(b), ...v(c));
    }
    this.e = new Float32Array(out); this.n = out.length / 6;
  }
  draw(g: G2, x: number, y: number, w: number, h: number, yaw: number, t: number, col: string, k = 1) {
    const cx = (this.min.x + this.max.x) / 2, cy = (this.min.y + this.max.y) / 2, cz = (this.min.z + this.max.z) / 2;
    const sz = Math.max(this.max.x - this.min.x, this.max.y - this.min.y, this.max.z - this.min.z) || 1;
    const s = (Math.min(w, h * 1.4) / sz) * 0.92, c = Math.cos(yaw), sn = Math.sin(yaw), tilt = 0.32, ct = Math.cos(tilt), st = Math.sin(tilt);
    const sweep = ((t * 0.45) % 1) * h;
    const P = (i: number): [number, number, number] => { const X = this.e[i] - cx, Y = this.e[i + 1] - cy, Z = this.e[i + 2] - cz; const rx = X * c + Z * sn, rz = -X * sn + Z * c; const ry = Y * ct - rz * st; return [x + w / 2 + rx * s, y + h / 2 - ry * s, rz]; };
    g.lineWidth = 1;
    const n = Math.floor(this.n * k);
    g.strokeStyle = col; g.globalAlpha = 0.55; g.beginPath();
    for (let i = 0; i < n; i++) { const a = P(i * 6), b = P(i * 6 + 3); g.moveTo(Math.round(a[0]) + 0.5, Math.round(a[1]) + 0.5); g.lineTo(Math.round(b[0]) + 0.5, Math.round(b[1]) + 0.5); }
    g.stroke();
    // the lit band under the sweep line
    g.globalAlpha = 1; g.strokeStyle = C.cream; g.beginPath();
    for (let i = 0; i < n; i++) { const a = P(i * 6), b = P(i * 6 + 3); if (Math.abs(a[1] - y - sweep) < 3) { g.moveTo(Math.round(a[0]) + 0.5, Math.round(a[1]) + 0.5); g.lineTo(Math.round(b[0]) + 0.5, Math.round(b[1]) + 0.5); } }
    g.stroke();
    g.fillStyle = col; g.globalAlpha = 0.8; g.fillRect(x, Math.round(y + sweep), w, 1); g.globalAlpha = 1;
  }
}
