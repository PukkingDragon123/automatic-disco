// The title's NAV as a machined console in 3D (physically based library metals, stage3d.ts), the same make as the
// wordmark: a gunmetal backplate on two chrome rails with corner bolts; for every entry a SOCKET BLOCK (a recessed,
// brass-ringed socket holding the entry's live 3D icon) and a WING plate (dark anodised face in a brushed steel bevel,
// rivets at the corners, a light strip along its foot) that carries the label (DOM text laid over it, crisp). The
// focused entry slides out, its foot light burns amber, a glass sheen sweeps across it and the lit SLIDER in the
// rail's channel runs to it; a disabled entry is dark. Compact (a panel is open): the wings retract behind their
// sockets and the console becomes a column of icon buttons. labelRect(i) gives each wing's face on screen (css px).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LiveView, PBR, pbr, studio } from './stage3d';
import { iconModel, type NavId, type Anim } from './icons';

const WING = 5.6, H = 1, H1 = 1.32, GAP = 0.22, SOCK = 1.16;
interface Ent { id: NavId; g: THREE.Group; wing: THREE.Group; sock: THREE.Group; icon: THREE.Group; anim: Anim; foot: THREE.MeshStandardMaterial; face: THREE.MeshStandardMaterial; sheen: THREE.Mesh; h: number; y: number; hot: number; out: number; off: boolean; press: number }
const rb = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 4, r);
function sheenTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 16; const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.42, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,248,230,0.9)'); gr.addColorStop(0.53, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.6, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 16);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class NavConsole {
  readonly view: LiveView;
  private ents: Ent[] = [];
  private slider: THREE.Group; private sliderLamp: THREE.MeshStandardMaterial; private sliderY = 0;
  private plate: THREE.Mesh; private focus = 0; private compact = 0; private compactGoal = 0;
  private sheenT: THREE.CanvasTexture;
  readonly height: number;
  /** css px per scene unit */
  readonly px: number;
  constructor(ids: NavId[], primary: number, readonly cssW: number) {
    // the scene units: the console is WING + SOCK wide; css px per unit from the width given
    const total = SOCK + 0.12 + WING + 0.5;
    this.px = cssW / total;
    const rows = ids.map((_, i) => (i === primary ? H1 : H));
    const inner = rows.reduce((a, b) => a + b, 0) + GAP * (ids.length - 1);
    const sceneH = inner + 0.7;
    this.height = Math.round(sceneH * this.px);
    this.view = new LiveView(cssW, this.height, { fov: 10, fps: 30 });
    const v = this.view; v.cv.classList.add('tt-console');
    studio(v.scene, { key: 2.3, rim: 3.0, fill: 0.8 });
    const warm = new THREE.DirectionalLight(0xffc890, 1.4); warm.position.set(-3, 2, -2); v.scene.add(warm);
    // the camera: straight on, a hair from the right and above (the plates' thickness shows), framing the console
    const fov = THREE.MathUtils.degToRad(10), dist = (sceneH / 2) / Math.tan(fov / 2);
    v.cam.position.set(0.35, 0.25, dist); v.cam.lookAt(0, 0, 0); v.cam.updateProjectionMatrix();
    // the backplate on its rails
    this.plate = new THREE.Mesh(rb(total - 0.1, sceneH - 0.12, 0.12, 0.08), pbr({ tex: 'metal_anodised_grey', color: 0x5a636c, metal: 0.75, rough: 0.5, scale: 2 }));
    this.plate.position.set(0, 0, -0.2); v.scene.add(this.plate);
    for (const x of [-total / 2 + 0.16, total / 2 - 0.16]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, sceneH - 0.3, 16), PBR.chrome()); r.position.set(x, 0, -0.1); v.scene.add(r); }
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 6), PBR.chrome()); b.rotation.x = Math.PI / 2; b.position.set(x * (total / 2 - 0.16), y * (sceneH / 2 - 0.12), -0.11); v.scene.add(b); }
    // the slider's channel, down the left edge, and the lit slider in it
    const chan = new THREE.Mesh(rb(0.14, inner + 0.1, 0.06, 0.03), pbr({ color: 0x0a0c0e, metal: 0.4, rough: 0.7 })); chan.position.set(-total / 2 + 0.36, 0, -0.12); v.scene.add(chan);
    this.slider = new THREE.Group(); this.slider.position.set(-total / 2 + 0.36, 0, -0.06); v.scene.add(this.slider);
    this.sliderLamp = PBR.lamp(0xffa030, 2.4);
    this.slider.add(new THREE.Mesh(rb(0.1, 0.62, 0.08, 0.03), this.sliderLamp));
    const glow = new THREE.PointLight(0xffa040, 1.6, 2.2, 2); glow.position.z = 0.3; this.slider.add(glow);
    this.sheenT = sheenTex();
    // the entries
    let y = inner / 2;
    ids.forEach((id, i) => {
      const h = rows[i]; y -= h / 2;
      const g = new THREE.Group(); g.position.set(-total / 2 + 0.55 + SOCK / 2, y, 0); v.scene.add(g);
      // the wing (behind the socket at its left end, so it can retract behind it)
      const wing = new THREE.Group(); wing.position.set(SOCK / 2 - 0.1, 0, -0.02); g.add(wing);
      const bevel = new THREE.Mesh(rb(WING + 0.08, h + 0.06, 0.12, 0.06), PBR.steel(3)); bevel.position.set(WING / 2, 0, -0.03); wing.add(bevel);
      const face = pbr({ tex: 'metal_anodised_grey', color: i === primary ? 0x40505e : 0x353c44, metal: 0.7, rough: 0.42, scale: 3 }).clone();
      const fm = new THREE.Mesh(rb(WING - 0.12, h - 0.14, 0.1, 0.04), face); fm.position.set(WING / 2, 0.01, 0.02); wing.add(fm);
      for (const [x, yy] of [[0.28, 1], [WING - 0.16, 1], [0.28, -1], [WING - 0.16, -1]]) { const rv = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), PBR.machined()); rv.rotation.x = Math.PI / 2; rv.position.set(x, yy * (h / 2 - 0.09), 0.075); wing.add(rv); }
      const foot = PBR.lamp(0x3a6a8a, 0.4).clone(); const fl = new THREE.Mesh(rb(WING - 0.5, 0.035, 0.03, 0.012), foot); fl.position.set(WING / 2 + 0.12, -h / 2 + 0.1, 0.075); wing.add(fl);
      const sheen = new THREE.Mesh(new THREE.PlaneGeometry(WING - 0.2, h - 0.2), new THREE.MeshBasicMaterial({ map: this.sheenT.clone(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      sheen.position.set(WING / 2, 0.01, 0.08); wing.add(sheen);
      // the socket block with its recess, ringed in brass, and the icon in it
      const sock = new THREE.Group(); g.add(sock);
      sock.add(new THREE.Mesh(rb(SOCK, Math.max(h, SOCK * 0.92), 0.26, 0.08), pbr({ tex: 'metal_brushed', color: 0x8a929a, metal: 0.9, rough: 0.36, scale: 2 })));
      const rr = Math.min(h, SOCK) * 0.4;
      const well = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr * 0.92, 0.08, 40), pbr({ color: 0x07090b, metal: 0.3, rough: 0.8 })); well.rotation.x = Math.PI / 2; well.position.z = 0.1; sock.add(well);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr + 0.02, 0.035, 12, 48), PBR.brass()); ring.position.z = 0.14; sock.add(ring);
      for (const a of [0.8, 2.4, 3.9, 5.5]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 6), PBR.chrome()); s.rotation.x = Math.PI / 2; s.position.set(Math.cos(a) * (SOCK * 0.42), Math.sin(a) * (Math.max(h, SOCK * 0.92) * 0.42), 0.14); sock.add(s); }
      const [icon, anim] = iconModel(id, rr * 1.3); icon.position.z = 0.42; sock.add(icon);
      this.ents.push({ id, g, wing, sock, icon, anim, foot, face, sheen, h, y, hot: 0, out: 0, off: false, press: 0 });
      y -= h / 2 + GAP;
    });
    this.sliderY = this.ents[0]?.y ?? 0;
    v.onUpdate = (dt, t) => this.tick(dt, t);
  }
  setFocus(i: number) { this.focus = i; }
  setOff(i: number, off: boolean) {
    const e = this.ents[i]; if (!e) return; e.off = off;
    e.face.color.setHex(off ? 0x23272b : 0x353c44);
  }
  /** a panel is open: the wings retract behind their sockets */
  setCompact(on: boolean) { this.compactGoal = on ? 1 : 0; }
  press(i: number) { const e = this.ents[i]; if (e) e.press = 1; }
  /** the wing's face of entry i on the canvas, css px (for the DOM label laid over it) */
  labelRect(i: number): { x: number; y: number; w: number; h: number; k: number } {
    const e = this.ents[i]; const v = this.view;
    const a = new THREE.Vector3(SOCK / 2 + 0.25, e.h / 2 - 0.08, 0.08), b = new THREE.Vector3(SOCK / 2 - 0.1 + WING - 0.2, -e.h / 2 + 0.14, 0.08);
    e.g.updateMatrixWorld(); a.applyMatrix4(e.g.matrixWorld).project(v.cam); b.applyMatrix4(e.g.matrixWorld).project(v.cam);
    const x0 = (a.x * 0.5 + 0.5) * v.w, y0 = (-a.y * 0.5 + 0.5) * v.h, x1 = (b.x * 0.5 + 0.5) * v.w, y1 = (-b.y * 0.5 + 0.5) * v.h;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, k: 1 - this.compact };
  }
  /** the socket of entry i on the canvas, css px (the hit area when compact) */
  socketRect(i: number) {
    const e = this.ents[i], v = this.view, c = new THREE.Vector3(0, 0, 0.1);
    e.g.updateMatrixWorld(); c.applyMatrix4(e.g.matrixWorld).project(v.cam);
    const cx = (c.x * 0.5 + 0.5) * v.w, cy = (-c.y * 0.5 + 0.5) * v.h, r = (SOCK / 2) * this.px;
    return { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
  }
  private tick(dt: number, t: number) {
    this.compact += (this.compactGoal - this.compact) * Math.min(1, dt * 7);
    const k = 1 - Math.pow(1 - this.compact, 2);
    this.ents.forEach((e, i) => {
      const on = i === this.focus && !e.off ? 1 : 0;
      e.hot += (on - e.hot) * Math.min(1, dt * 9);
      e.out += ((i === this.focus ? 1 : 0) - e.out) * Math.min(1, dt * 10);
      e.press = Math.max(0, e.press - dt * 5);
      // the focused entry slides out toward the viewer and right; a press punches it in
      e.g.position.x = -this.width() / 2 + 0.55 + SOCK / 2 + e.out * 0.18 * (1 - k);
      e.g.position.z = e.out * 0.12 - Math.sin(e.press * Math.PI) * 0.1;
      // compact: the wing slides left behind the socket and narrows away
      e.wing.position.x = SOCK / 2 - 0.1 - k * (WING - 0.1);
      e.wing.scale.x = 1 - k * 0.95; e.wing.visible = k < 0.98;
      e.foot.emissive.setHex(e.hot > 0.5 ? 0xffa030 : 0x3a6a8a);
      e.foot.emissiveIntensity = e.off ? 0.05 : 0.45 + e.hot * 2.6;
      const sm = e.sheen.material as THREE.MeshBasicMaterial;
      sm.opacity = e.hot * 0.55 * (1 - k);
      if (sm.map) sm.map.offset.x = ((t * 0.4) % 1.6) - 0.8;
      e.icon.rotation.y += dt * (0.3 + e.hot * 2.2);
      e.icon.rotation.x = -0.12 + Math.sin(t * 0.7 + i) * 0.05;
      const s = 1 + e.hot * 0.12; e.icon.scale.setScalar(e.icon.userData.s0 ?? (e.icon.userData.s0 = e.icon.scale.x)); e.icon.scale.multiplyScalar(s);
      e.anim(e.icon, t, e.off ? 0 : e.hot, dt);
    });
    const f = this.ents[this.focus];
    if (f) { this.sliderY += (f.y - this.sliderY) * Math.min(1, dt * 12); this.slider.position.y = this.sliderY; }
    this.sliderLamp.emissiveIntensity = 2 + Math.sin(t * 5) * 0.6;
  }
  private width() { return SOCK + 0.12 + WING + 0.5; }
  dispose() { this.view.dispose(); }
}
