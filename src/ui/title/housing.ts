// The title's panels in the same make as its wordmark and console (MENU v8): a machined housing rendered in 3D with
// physically based library metals (stage3d.ts) behind the DOM content: an anodised slab in a brushed-steel bevel,
// a recessed well behind a bright lip where the content sits, a brass nameplate on the hood (the title in Alagard
// over it), hex bolts in the corners, rivet rows, an amber edge light under the hood, two status lamps, a hazard plate
// on the foot. Drawn once per size at device resolution (it repaints when the element resizes).
//   tpanel({ title, serial, head, foot, side, tone }) -> a kit-compatible Panel ({ el, body, section, text, kv, status })
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stage, pbr, PBR, envMap } from './stage3d';
import { DPR } from './pview';
import { section, para, kv, status, type Panel, type TextOpts, type KvOpts, type StatusKind } from '../kit/panel';

export interface TOpts { title?: string; serial?: string; head?: number; foot?: number; side?: number; tone?: 'gun' | 'dark' | 'steel'; cls?: string; lamps?: boolean; hazard?: boolean }
const TONE = { gun: 0x4a535c, dark: 0x2e343a, steel: 0x7a828a };
const cache = new Map<string, HTMLCanvasElement>();

function build(w: number, h: number, o: TOpts): THREE.Group {
  const g = new THREE.Group();
  const head = o.head ?? (o.title ? 40 : 14), foot = o.foot ?? 16, side = o.side ?? 12, D = 16;
  const r = Math.min(14, Math.min(w, h) * 0.08);
  const rb = (W: number, H: number, d: number, rr: number) => new RoundedBoxGeometry(Math.max(1, W), Math.max(1, H), d, 3, Math.max(0.5, Math.min(rr, W / 2 - 0.1, H / 2 - 0.1)));
  const at = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, -y, z); g.add(m); return m; };
  // the bevel (bright steel), then the slab
  // library textures repeat about every 200 css px across the faces
  const rep = Math.max(1, Math.round(Math.max(w, h) / 200));
  at(new THREE.Mesh(rb(w + 6, h + 6, D - 4, r + 3), PBR.steel(rep)), w / 2, h / 2, -D / 2 - 2);
  at(new THREE.Mesh(rb(w, h, D, r), pbr({ tex: 'metal_anodised_grey', color: TONE[o.tone ?? 'gun'], metal: 0.72, rough: 0.46, scale: rep, env: 0.55 })), w / 2, h / 2, -D / 2);
  // the well: a dark recess behind a raised lip
  const ww = w - side * 2, wh = h - head - foot;
  if (ww > 10 && wh > 10) {
    at(new THREE.Mesh(rb(ww + 10, wh + 10, 6, 9), pbr({ tex: 'metal_machined', color: 0xd0d6dc, metal: 0.95, rough: 0.25, scale: 2 })), w / 2, head + wh / 2, 2.5);
    at(new THREE.Mesh(rb(ww, wh, 6, 6), pbr({ color: 0x040507, metal: 0, rough: 1, env: 0.05 })), w / 2, head + wh / 2, 3.2);
    // screws at the lip's corners
    const sc: THREE.BufferGeometry[] = [];
    for (const [x, y] of [[w / 2 - ww / 2 - 1, head - 1], [w / 2 + ww / 2 + 1, head - 1], [w / 2 - ww / 2 - 1, head + wh + 1], [w / 2 + ww / 2 + 1, head + wh + 1]]) { const c = new THREE.CylinderGeometry(3, 3, 2, 12); c.rotateX(Math.PI / 2); c.translate(x, -y, 6); sc.push(c); }
    g.add(new THREE.Mesh(mergeGeometries(sc), PBR.chrome()));
  }
  // the hood: the edge light and the lamps
  if (head >= 24) {
    at(new THREE.Mesh(rb(w - r * 2 - 20, 2.2, 2, 1), PBR.lamp(0xffa030, 1.6)), w / 2, head - 6, 1);
    if (o.lamps !== false && w > 200) for (const [k, c] of [[0, 0x4cff78], [1, 0xffb030]] as [number, number][]) at(new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 10), PBR.lamp(c, k === 0 ? 1.8 : 0.5)), w - r - 18 - k * 14, head / 2 - 2, 2);
    // vent slots on the hood, right of the middle
    if (w > 360) { const vs: THREE.BufferGeometry[] = []; const n = Math.min(10, Math.floor(w / 90)); for (let i = 0; i < n; i++) { const b = new THREE.BoxGeometry(3.2, Math.max(8, head - 22), 2); b.translate(w * 0.58 + i * 8, -(head / 2 - 3), 0.6); vs.push(b); } g.add(new THREE.Mesh(mergeGeometries(vs), pbr({ color: 0x050607, metal: 0.2, rough: 0.9, env: 0.1 }))); }
    // the nameplate
    if (o.title) { const pw = Math.min(w * 0.6, o.title.length * 12 + 36); at(new THREE.Mesh(rb(pw, 24, 4, 3), PBR.brass(1)), r + 14 + pw / 2, head / 2 - 2, 1.5); }
  }
  // bolts in the corners and rivet rows along the hood and the foot
  const bolts: THREE.BufferGeometry[] = [], rivets: THREE.BufferGeometry[] = [];
  for (const [x, y] of [[r * 0.6 + 6, r * 0.6 + 6], [w - r * 0.6 - 6, r * 0.6 + 6], [r * 0.6 + 6, h - r * 0.6 - 6], [w - r * 0.6 - 6, h - r * 0.6 - 6]]) { const b = new THREE.CylinderGeometry(5, 5, 3, 6); b.rotateX(Math.PI / 2); b.translate(x, -y, 1.6); bolts.push(b); }
  for (let x = r + 30; x < w - r - 30; x += 34) for (const y of [4.5, h - 4.5]) { const s = new THREE.SphereGeometry(2.2, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2); s.rotateX(Math.PI / 2); s.translate(x, -y, 0.2); rivets.push(s); }
  if (bolts.length) g.add(new THREE.Mesh(mergeGeometries(bolts), PBR.chrome()));
  if (rivets.length) g.add(new THREE.Mesh(mergeGeometries(rivets), PBR.machined()));
  // the hazard plate on the foot
  if (o.hazard !== false && foot >= 12 && w > 220) {
    const hw = Math.min(140, w * 0.25);
    at(new THREE.Mesh(rb(hw, foot - 7, 2, 1.5), pbr({ color: 0xe0b030, metal: 0.2, rough: 0.5 })), r + 16 + hw / 2, h - foot / 2, 0.8);
    const st: THREE.BufferGeometry[] = [];
    for (let x = 4; x < hw - 4; x += 12) { const b = new THREE.BoxGeometry(4.5, foot - 7, 0.5); b.translate(r + 16 + x, -(h - foot / 2), 2.1); st.push(b); }
    if (st.length) g.add(new THREE.Mesh(mergeGeometries(st), pbr({ color: 0x15161a, metal: 0.2, rough: 0.6 })));
  }
  return g;
}

/** render a housing of w x h css px (pad around it for the bevel and shadow) into a canvas at the device ratio */
function shootHousing(w: number, h: number, o: TOpts, pad: number): HTMLCanvasElement | null {
  const k = DPR(), key = `${w}x${h}|${k}|` + JSON.stringify(o);
  const hit = cache.get(key); if (hit) return hit;
  const r = stage(); if (!r) return null;
  const W = Math.round((w + pad * 2) * k), H = Math.round((h + pad * 2) * k);
  const scene = new THREE.Scene(); scene.environment = envMap();
  const key1 = new THREE.DirectionalLight(0xfff0dc, 2.2); key1.position.set(-0.5, 0.8, 1); scene.add(key1);
  const rim = new THREE.DirectionalLight(0x9ac0ff, 1.2); rim.position.set(0.7, -0.4, 0.6); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xb0c0d8, 0x30281c, 0.5));
  scene.add(build(w, h, o));
  const cam = new THREE.OrthographicCamera(-pad, w + pad, pad, -(h + pad), -500, 500);
  // a hair of obliquity so the bevels and lips catch the light like the console's; the camera sits on its own
  // view axis through the origin so the housing's face plane stays registered with the DOM box (no 8-10 px drift)
  cam.rotation.set(0.04, -0.05, 0); cam.position.set(0, 0, 200).applyEuler(cam.rotation);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const c = r.domElement;
  if (c.width < W || c.height < H) r.setSize(Math.max(c.width, W), Math.max(c.height, H), false);
  r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.setScissorTest(true); r.setClearColor(0x000000, 0); r.clear();
  r.render(scene, cam); r.setScissorTest(false);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  out.getContext('2d')!.drawImage(c, 0, c.height - H, W, H, 0, 0, W, H);
  scene.traverse((m) => { const me = m as THREE.Mesh; if (me.isMesh) me.geometry.dispose(); });
  cache.set(key, out); if (cache.size > 40) cache.delete(cache.keys().next().value as string);
  return out;
}

let css = false;
function installCss() {
  if (css) return; css = true;
  const s = document.createElement('style'); s.textContent = `
.tp { position: relative; box-sizing: border-box; isolation: isolate; color: #e8e2c8; font-family: 'Alagard', monospace; }
.tp-cv { position: absolute; z-index: -1; pointer-events: none; filter: drop-shadow(0 8px 12px rgba(0,0,0,.55)); }
.tp-body { position: relative; min-width: 0; min-height: 0; }
.tp-title.k7-t16 { position: absolute; top: 0; color: #2a1c08; text-shadow: 0 1px 0 rgba(255,236,190,.45); letter-spacing: 1px; pointer-events: none; }
.tp-serial.k7-t16 { position: absolute; top: 0; color: #8a9aa4; pointer-events: none; }
`; document.head.append(s);
}
/** a title panel: kit-compatible API over the 3D housing */
export function tpanel(o: TOpts = {}): Panel {
  installCss();
  const head = o.head ?? (o.title ? 40 : 14), foot = o.foot ?? 16, side = o.side ?? 12, pad = 14;
  const el = document.createElement('div'); el.className = 'tp' + (o.cls ? ' ' + o.cls : '');
  el.style.padding = `${head + 8}px ${side + 8}px ${foot + 8}px`;
  const body = document.createElement('div'); body.className = 'tp-body'; el.append(body);
  const cv = document.createElement('canvas'); cv.className = 'tp-cv'; el.prepend(cv);
  let title = o.title ?? '';
  const tl = document.createElement('div'); tl.className = 'k7-t16 tp-title'; el.append(tl);
  const sr = document.createElement('div'); sr.className = 'k7-t16 tp-serial'; el.append(sr);
  let lastW = 0, lastH = 0;
  const paint = (force = false) => {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (w < 20 || h < 20 || !el.isConnected) return;
    if (!force && w === lastW && h === lastH) return;
    lastW = w; lastH = h;
    const img = shootHousing(w, h, { ...o, title }, pad); if (!img) return;
    cv.width = img.width; cv.height = img.height; cv.getContext('2d')!.drawImage(img, 0, 0);
    cv.style.left = -pad + 'px'; cv.style.top = -pad + 'px'; cv.style.width = w + pad * 2 + 'px'; cv.style.height = h + pad * 2 + 'px';
    const r = Math.min(14, Math.min(w, h) * 0.08);
    tl.textContent = title; tl.style.left = r + 14 + 18 + 'px'; tl.style.top = Math.round(head / 2 - 2 - 9) + 'px';
    sr.textContent = o.serial ?? ''; sr.style.left = r + 14 + Math.min(w * 0.6, title.length * 12 + 36) + 14 + 'px'; sr.style.top = Math.round(head / 2 - 2 - 9) + 'px';
  };
  let raf = 0;
  const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paint()); }); ro.observe(el);
  requestAnimationFrame(() => paint());
  const api: Panel = {
    el: el as HTMLDivElement, body, frame: null,
    lamp: () => {}, setTitle: (t) => { if (t !== title) { title = t; paint(true); } }, repaint: () => paint(true),
    dispose: () => { ro.disconnect(); el.remove(); },
    section: (t: string, r?: string) => { const e = section(t, r); body.append(e); return e; },
    text: (t: string, oo?: TextOpts) => { const e = para(t, oo); body.append(e); return e; },
    kv: (k: string, v: string | number, oo?: KvOpts) => { const e = kv(k, v, oo); body.append(e.el); return e; },
    status: (t: string, kind?: StatusKind) => { const e = status(t, kind); body.append(e.el); return e; },
  };
  return api;
}
