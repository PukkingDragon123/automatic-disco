// The title's nav icons: small detailed 3D models in physically based library materials (stage3d.ts), rendered live
// at device resolution: they turn slowly at rest; pointed at, they spin up and light up.
//   CONTINUE        the UNAA drop pod (heat shield, hull panels, the orange band, a lit port, legs, RCS, a beacon)
//   NEW EXPEDITION  a survey beacon planted with the programme's flag (the cloth waves, the lamp blinks)
//   LOAD            a rugged data drive (anodised case, rubber corners, a label plate, LEDs that chase, gold pins)
//   SETTINGS        a gear train on a base plate (brass, steel and copper wheels meshing)
//   CODEX           the field journal (leather boards, brass corners, a strap and buckle, a ribbon; it opens)
//   QUIT            the main power lever (a hazard plate, a pivot, a red grip, a warning lamp)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { gearGeo } from '../kit/hardware';
import { LiveView, PBR, pbr, studio } from './stage3d';

export type NavId = 'continue' | 'new' | 'load' | 'settings' | 'codex' | 'quit';
type Anim = (root: THREE.Group, t: number, hot: number, dt: number) => void;
const add = <T extends THREE.Object3D>(p: THREE.Object3D, o: T, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): T => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };
const M = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);
const cyl = (r0: number, r1: number, h: number, s = 24) => new THREE.CylinderGeometry(r0, r1, h, s);
const rbox = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, r);

function pod(): [THREE.Group, Anim] {
  const g = new THREE.Group();
  const shield = M(new THREE.LatheGeometry([[0, 0], [0.5, 0.0], [0.6, 0.06], [0.62, 0.12], [0.56, 0.18], [0, 0.18]].map(([r, y]) => new THREE.Vector2(r, y)), 48), pbr({ tex: 'metal_dark', metal: 0.4, rough: 0.8, scale: 2, color: 0x8a7a6a }));
  g.add(shield);
  const body = M(new THREE.LatheGeometry([[0.55, 0.16], [0.53, 0.3], [0.42, 0.78], [0.33, 0.96], [0.2, 1.08], [0.06, 1.13], [0, 1.135]].map(([r, y]) => new THREE.Vector2(r, y)), 48), PBR.hull(2));
  g.add(body);
  add(g, M(cyl(0.505, 0.5, 0.1, 48), PBR.orange()), 0, 0.36);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(g, M(new THREE.BoxGeometry(0.012, 0.62, 0.015), PBR.gun()), Math.sin(a) * 0.475, 0.62, Math.cos(a) * 0.475, -0.2 * Math.cos(a) * 0, a, 0).rotation.set(Math.cos(a) * 0.19, a, -Math.sin(a) * 0 ); }
  // the port, lit from inside
  const port = new THREE.Group(); add(g, port, 0, 0.66, 0.43, -0.25);
  const glow = pbr({ color: 0x1a3440, metal: 0.1, rough: 0.1, emissive: 0x58e0ff, emissiveK: 0.6 });
  add(port, M(cyl(0.1, 0.1, 0.03, 32), glow), 0, 0, 0, Math.PI / 2);
  add(port, M(new THREE.TorusGeometry(0.105, 0.022, 10, 32), PBR.brass()), 0, 0, 0.012);
  // the hatch frame and its handle
  add(g, M(new THREE.BoxGeometry(0.03, 0.34, 0.03), PBR.gun()), -0.3, 0.6, 0.39, -0.2, -0.6);
  // RCS quads round the shoulder
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const q = add(g, new THREE.Group(), Math.sin(a) * 0.36, 0.86, Math.cos(a) * 0.36, 0, a); add(q, M(rbox(0.09, 0.09, 0.06, 0.015), PBR.gun()), 0, 0, 0.02); add(q, M(cyl(0.018, 0.026, 0.05, 10), PBR.dark()), 0.04, 0, 0.05, 0, 0, Math.PI / 2); }
  // legs and pads
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const leg = add(g, M(cyl(0.025, 0.025, 0.55, 10), PBR.machined()), Math.sin(a) * 0.62, 0.1, Math.cos(a) * 0.62);
    leg.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
    add(g, M(cyl(0.09, 0.11, 0.035, 20), PBR.dark()), Math.sin(a) * 0.78, -0.13, Math.cos(a) * 0.78);
    const st = add(g, M(cyl(0.012, 0.012, 0.42, 8), PBR.chrome()), Math.sin(a) * 0.52, 0.02, Math.cos(a) * 0.52); st.rotation.set(Math.cos(a) * 1.0, 0, -Math.sin(a) * 1.0);
  }
  // the beacon mast
  add(g, M(cyl(0.012, 0.012, 0.22, 8), PBR.chrome()), 0.05, 1.22, 0);
  const lamp = PBR.lamp(0xff3020, 0.4); add(g, M(new THREE.SphereGeometry(0.03, 12, 10), lamp), 0.05, 1.34, 0);
  const thr = pbr({ color: 0x100804, metal: 0, rough: 1, emissive: 0xff7a20, emissiveK: 0 }); add(g, M(cyl(0.3, 0.38, 0.02, 32), thr), 0, -0.005, 0);
  return [g, (_r, t, hot) => {
    glow.emissiveIntensity = 0.6 + hot * 1.8;
    lamp.emissiveIntensity = (Math.sin(t * 4) > 0.6 ? 3 : 0.3) * (0.6 + hot * 0.6);
    thr.emissiveIntensity = hot * (2.2 + Math.sin(t * 40) * 0.3);
  }];
}

function flagTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d')!;
  g.fillStyle = '#1c3a6a'; g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#d8662a'; g.fillRect(0, 112, 256, 22);
  g.fillStyle = '#e8ecef'; g.fillRect(0, 134, 256, 6);
  g.strokeStyle = '#e8ecef'; g.lineWidth = 7; g.beginPath(); g.arc(96, 64, 34, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.ellipse(96, 64, 14, 34, 0, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(62, 64); g.lineTo(130, 64); g.stroke();
  g.strokeStyle = '#d8a848'; g.lineWidth = 5; g.beginPath(); g.ellipse(96, 64, 52, 16, -0.35, 0, Math.PI * 2); g.stroke();
  // cloth weave: faint threads
  g.globalAlpha = 0.08; g.fillStyle = '#000'; for (let y = 0; y < 160; y += 3) g.fillRect(0, y, 256, 1); g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function beacon(): [THREE.Group, Anim] {
  const g = new THREE.Group();
  add(g, M(cyl(0.16, 0.22, 0.12, 24), PBR.gun()), 0, 0.06);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const l = add(g, M(cyl(0.022, 0.018, 0.5, 10), PBR.machined()), Math.sin(a) * 0.24, 0.02, Math.cos(a) * 0.24); l.rotation.set(Math.cos(a) * 1.1, 0, -Math.sin(a) * 1.1); add(g, M(cyl(0.05, 0.06, 0.02, 12), PBR.dark()), Math.sin(a) * 0.44, -0.07, Math.cos(a) * 0.44); }
  add(g, M(cyl(0.028, 0.03, 1.5, 16), PBR.chrome()), 0, 0.85);
  for (const y of [0.2, 0.9, 1.45]) add(g, M(cyl(0.045, 0.045, 0.05, 16), PBR.brass()), 0, y);
  // the flag
  const fg = new THREE.PlaneGeometry(0.72, 0.45, 18, 8); fg.translate(0.36, 0, 0);
  const base = Float32Array.from((fg.attributes.position as THREE.BufferAttribute).array as Float32Array);
  const flag = add(g, M(fg, new THREE.MeshStandardMaterial({ map: flagTex(), side: THREE.DoubleSide, roughness: 0.85, metalness: 0 })), 0.03, 1.28);
  // the beacon lamp: a caged glass dome
  const lampM = PBR.lamp(0xffb040, 1.2);
  add(g, M(new THREE.SphereGeometry(0.06, 16, 12), lampM), 0, 1.68);
  add(g, M(new THREE.SphereGeometry(0.085, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), pbr({ color: 0xffe0b0, metal: 0, rough: 0.05, opacity: 0.35, env: 1.5 })), 0, 1.64);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; add(g, M(cyl(0.006, 0.006, 0.12, 6), PBR.brass()), Math.sin(a) * 0.088, 1.68, Math.cos(a) * 0.088); }
  add(g, M(cyl(0.07, 0.07, 0.03, 16), PBR.brass()), 0, 1.62);
  let ph = 0;
  return [g, (_r, t, hot, dt) => {
    ph += dt * (2 + hot * 5);
    const pa = fg.attributes.position as THREE.BufferAttribute, a = pa.array as Float32Array;
    for (let i = 0; i < pa.count; i++) { const x = base[i * 3]; a[i * 3 + 2] = Math.sin(ph * 2 - x * 9) * x * (0.08 + hot * 0.06); a[i * 3 + 1] = base[i * 3 + 1] - x * x * 0.12; }
    pa.needsUpdate = true; fg.computeVertexNormals(); void flag;
    lampM.emissiveIntensity = (0.5 + 0.5 * Math.max(0, Math.sin(t * 3))) * (1 + hot * 3);
  }];
}

function drive(): [THREE.Group, Anim] {
  const g = new THREE.Group();
  add(g, M(rbox(1.0, 0.24, 0.66, 0.06), PBR.gun(3)), 0, 0.12);
  add(g, M(rbox(0.74, 0.03, 0.42, 0.012), PBR.steel(3)), -0.06, 0.25, 0);
  // the label plate (cream enamel) with its stripe
  add(g, M(new THREE.BoxGeometry(0.4, 0.008, 0.2), pbr({ tex: 'enamel_cream', metal: 0, rough: 0.6 })), -0.12, 0.268, -0.04);
  add(g, M(new THREE.BoxGeometry(0.4, 0.009, 0.04), PBR.orange()), -0.12, 0.269, 0.05);
  // rubber corners
  for (const [x, z] of [[-0.48, -0.31], [0.48, -0.31], [-0.48, 0.31], [0.48, 0.31]]) add(g, M(rbox(0.12, 0.28, 0.12, 0.04), PBR.rubber()), x, 0.12, z);
  // screws
  for (const [x, z] of [[-0.4, -0.18], [0.28, -0.18], [-0.4, 0.18], [0.28, 0.18]]) add(g, M(cyl(0.022, 0.022, 0.012, 12), PBR.chrome()), x, 0.268, z);
  // LEDs along the front edge
  const leds: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 5; i++) { const m = pbr({ color: 0x103018, metal: 0, rough: 0.3, emissive: i < 3 ? 0x40ff70 : 0xffb030, emissiveK: 0.4 }).clone(); leds.push(m); add(g, M(new THREE.BoxGeometry(0.05, 0.03, 0.02), m), 0.18 + i * 0.06, 0.16, 0.335); }
  // the connector: a dark port and gold pins
  add(g, M(new THREE.BoxGeometry(0.05, 0.1, 0.34), PBR.dark()), 0.52, 0.12, 0);
  for (let i = 0; i < 8; i++) add(g, M(new THREE.BoxGeometry(0.03, 0.012, 0.022), pbr({ color: 0xffd060, metal: 1, rough: 0.2 })), 0.55, 0.12, -0.13 + i * 0.037);
  // a carrying handle
  const h = add(g, M(new THREE.TorusGeometry(0.12, 0.018, 8, 20, Math.PI), PBR.chrome()), -0.5, 0.12, 0, 0, Math.PI / 2, Math.PI / 2); void h;
  return [g, (_r, t, hot) => {
    leds.forEach((m, i) => { m.emissiveIntensity = hot > 0.1 ? (Math.floor(t * 10) % 5 === i ? 3 : 0.3) : (i < 3 ? 1.1 : 0.2 + 0.8 * Math.max(0, Math.sin(t * 2 + i))); });
  }];
}

function gears(): [THREE.Group, Anim] {
  const g = new THREE.Group();
  add(g, M(rbox(1.5, 0.08, 1.05, 0.03), PBR.gun(3)), 0.05, 0.04);
  for (const [x, z] of [[-0.62, -0.42], [0.72, -0.42], [-0.62, 0.42], [0.72, 0.42]]) add(g, M(cyl(0.035, 0.035, 0.03, 6), PBR.chrome()), x, 0.09, z);
  const A = add(g, M(gearGeo(0.46, 16, 0.1, 0.16), PBR.brass(2)), -0.22, 0.2, -0.04, -Math.PI / 2);
  const B = add(g, M(gearGeo(0.3, 10, 0.12, 0.2), PBR.steel(2)), 0.44, 0.2, 0.12, -Math.PI / 2);
  const C = add(g, M(gearGeo(0.19, 8, 0.1, 0.24), PBR.copper()), 0.44, 0.33, -0.33, -Math.PI / 2);
  for (const [x, z, y] of [[-0.22, -0.04, 0.29], [0.44, 0.12, 0.29], [0.44, -0.33, 0.42]]) { add(g, M(cyl(0.05, 0.05, 0.08, 6), PBR.machined()), x, y, z); add(g, M(cyl(0.025, 0.025, y, 10), PBR.dark()), x, y / 2, z); }
  let a = 0;
  return [g, (_r, _t, hot, dt) => { a += dt * (0.35 + hot * 2.4); A.rotation.z = a; B.rotation.z = -a * 1.6 + 0.16; C.rotation.z = a * 2.5; }];
}

function journal(): [THREE.Group, Anim] {
  const g = new THREE.Group();
  const lea = PBR.leather();
  add(g, M(rbox(0.9, 0.05, 1.2, 0.02), lea), 0, 0.025);
  const pages = M(rbox(0.85, 0.2, 1.14, 0.015), pbr({ tex: 'enamel_cream', metal: 0, rough: 0.9, scale: 3, emissive: 0xffe0a0, emissiveK: 0 }));
  add(g, pages, 0.02, 0.15);
  add(g, M(rbox(0.07, 0.31, 1.2, 0.03), lea), -0.43, 0.15);
  const cover = new THREE.Group(); add(g, cover, -0.44, 0.275, 0);
  add(cover, M(rbox(0.9, 0.05, 1.2, 0.02), lea), 0.45, 0, 0);
  for (const z of [-0.54, 0.54]) { add(cover, M(new THREE.BoxGeometry(0.12, 0.06, 0.12), PBR.brass()), 0.84, 0.005, z); }
  add(cover, M(cyl(0.11, 0.11, 0.02, 32), PBR.brass()), 0.47, 0.03, 0);
  add(cover, M(cyl(0.075, 0.075, 0.024, 32), pbr({ color: 0x1c3a6a, metal: 0.3, rough: 0.3 })), 0.47, 0.035, 0);
  for (const z of [-0.54, 0.54]) add(g, M(new THREE.BoxGeometry(0.12, 0.06, 0.12), PBR.brass()), 0.4, 0.03, z);
  // the strap and buckle
  add(g, M(new THREE.BoxGeometry(0.1, 0.33, 0.03), pbr({ tex: 'leather_black', metal: 0, rough: 0.7 })), 0.47, 0.15, 0.61);
  add(g, M(new THREE.TorusGeometry(0.05, 0.012, 8, 4), PBR.brass()), 0.47, 0.2, 0.63, 0, 0, Math.PI / 4);
  add(g, M(new THREE.BoxGeometry(0.05, 0.004, 0.4), PBR.red()), 0.15, 0.3, -0.62, 0.9);
  let open = 0;
  return [g, (_r, _t, hot, dt) => { open += (hot - open) * Math.min(1, dt * 6); cover.rotation.z = open * 0.45; (pages.material as THREE.MeshStandardMaterial).emissiveIntensity = open * 0.25; }];
}

function lever(): [THREE.Group, Anim] {
  const g = new THREE.Group();
  add(g, M(rbox(0.9, 0.08, 1.1, 0.03), PBR.dark(3)), 0, 0.04);
  // hazard border: yellow enamel with black chevrons
  const yel = pbr({ color: 0xe8b830, metal: 0.2, rough: 0.5 }), blk = pbr({ color: 0x15161a, metal: 0.2, rough: 0.6 });
  add(g, M(new THREE.BoxGeometry(0.8, 0.01, 0.16), yel), 0, 0.085, 0.42);
  for (let i = 0; i < 6; i++) add(g, M(new THREE.BoxGeometry(0.05, 0.012, 0.2), blk), -0.33 + i * 0.13, 0.087, 0.42, 0, 0.6);
  for (const [x, z] of [[-0.38, -0.48], [0.38, -0.48], [-0.38, 0.48], [0.38, 0.48]]) add(g, M(cyl(0.03, 0.03, 0.03, 6), PBR.chrome()), x, 0.095, z);
  // the pivot housing, the arm, the red grip
  add(g, M(rbox(0.36, 0.2, 0.26, 0.04), PBR.gun()), 0, 0.18, -0.1);
  add(g, M(cyl(0.07, 0.07, 0.44, 20), PBR.machined()), 0, 0.24, -0.1, 0, 0, Math.PI / 2);
  const arm = add(g, new THREE.Group(), 0, 0.24, -0.1);
  add(arm, M(cyl(0.03, 0.03, 0.7, 12), PBR.chrome()), 0, 0.35, 0);
  add(arm, M(new THREE.CapsuleGeometry(0.06, 0.26, 6, 16), PBR.red()), 0, 0.72, 0, 0, 0, Math.PI / 2);
  const lamp = PBR.lamp(0xff2818, 0.2);
  add(g, M(new THREE.SphereGeometry(0.06, 16, 12), lamp), 0.3, 0.12, 0.22);
  add(g, M(new THREE.TorusGeometry(0.065, 0.015, 8, 20), PBR.chrome()), 0.3, 0.12, 0.22, Math.PI / 2);
  let k = 0;
  return [g, (_r, t, hot, dt) => { k += (hot - k) * Math.min(1, dt * 8); arm.rotation.x = -0.55 + k * 1.25; lamp.emissiveIntensity = 0.2 + k * (2.5 + Math.sin(t * 9) * 0.8); }];
}

const BUILD: Record<NavId, () => [THREE.Group, Anim]> = { continue: pod, new: beacon, load: drive, settings: gears, codex: journal, quit: lever };
/** a nav icon: the model on a slow turntable; `hot(true)` spins it up and lights it */
export class NavIcon {
  readonly view: LiveView;
  private root = new THREE.Group(); private anim: Anim; private hotK = 0; private isHot = false; private yaw = 0; private vy = 0; private press = 0;
  constructor(id: NavId, css = 60) {
    this.view = new LiveView(css, css, { fov: 22, fps: 30 });
    const v = this.view;
    v.cv.classList.add('tt-ico');
    studio(v.scene, { key: 2.6, rim: 3.2, fill: 0.6 });
    const [m, a] = BUILD[id](); this.anim = a;
    // fit: centre on the bounds, frame the sphere
    const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    m.position.sub(c); this.root.add(m); v.scene.add(this.root);
    const d = r / Math.sin(THREE.MathUtils.degToRad(11)) * 0.98;
    v.cam.position.set(0, d * 0.42, d * 0.91); v.cam.lookAt(0, 0, 0);
    this.yaw = 0.5;
    v.onUpdate = (dt, t) => {
      this.hotK += ((this.isHot ? 1 : 0) - this.hotK) * Math.min(1, dt * 6);
      this.vy *= Math.exp(-dt * 3);
      this.yaw += dt * (0.25 + this.hotK * 2.2) + this.vy * dt;
      this.press = Math.max(0, this.press - dt * 4);
      this.root.rotation.set(-0.05 + Math.sin(t * 0.7) * 0.04, this.yaw, Math.sin(t * 0.5) * 0.03);
      const s = 1 + this.hotK * 0.08 - Math.sin(this.press * Math.PI) * 0.12; this.root.scale.set(s, s * (1 - Math.sin(this.press * Math.PI) * 0.05), s);
      this.root.position.y = Math.sin(t * 1.3) * r * 0.02 + this.hotK * r * 0.04;
      this.anim(this.root, t, this.hotK, dt);
    };
  }
  get cv() { return this.view.cv; }
  hot(on: boolean) { this.isHot = on; }
  poke(v = 8) { this.vy += v; this.press = 1; }
  dispose() { this.view.dispose(); }
}
