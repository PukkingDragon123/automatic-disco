// The ODDWORLD wordmark, built from machined parts in 3D (MENU v8, the user's direction): every letter is assembled
// from real components in physically based library metals (stage3d.ts):
//   O  a brass ring gear on a ball bearing (it turns; the balls run round the race)
//   D  a riveted steel upright and a bent copper pipe for the bowl, bolted on flanges (one wears a pressure gauge
//      whose needle twitches, the last a red valve wheel)
//   W  four riveted bars pinned with hex bolts, a coil spring braced inside each V
//   R  upright, a pipe bowl, and its leg a hydraulic piston that cycles
//   L  upright and foot joined by a gusset with three bolts, a caged amber work lamp on top, its cable hanging
// The UNAA orange band runs across every upright. On the first reveal the parts fly in and clank into place one by
// one (kit sounds), then the gears start turning; a light sweeps across the metal now and then.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LiveView, PBR, pbr, studio } from './stage3d';
import { uiSfx } from '../kit/sound';

const T = 0.24, DEP = 0.2;      // stroke and depth (letter height 1)
interface Part { g: THREE.Group; to: THREE.Vector3; rot: THREE.Euler; from: THREE.Vector3; fromRot: THREE.Euler; delay: number; landed: boolean; heavy: boolean }
const easeBack = (t: number) => { const c = 1.6; t = Math.min(1, Math.max(0, t)); return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

export class MechLogo {
  readonly view: LiveView;
  private word = new THREE.Group();
  private parts: Part[] = [];
  private spin: { o: THREE.Object3D; axis: 'x' | 'y' | 'z'; k: number }[] = [];
  private balls: { g: THREE.Group; k: number }[] = [];
  private pistons: { rod: THREE.Object3D; foot: THREE.Object3D; dir: THREE.Vector3; base: THREE.Vector3; footBase: THREE.Vector3 }[] = [];
  private needle: THREE.Object3D | null = null;
  private lamp: { m: THREE.MeshStandardMaterial; l: THREE.PointLight } | null = null;
  private sweep: THREE.PointLight;
  private at = -1; private sounds = 0; private assembled = false; private run = 0;
  readonly width: number;
  constructor(cssW: number, cssH: number) {
    this.view = new LiveView(cssW, cssH, { fov: 13, fps: 30 });
    const v = this.view; v.cv.classList.add('tt-mech');
    studio(v.scene, { key: 2.2, rim: 3.4, fill: 0.9 });
    this.sweep = new THREE.PointLight(0xfff0d0, 0, 6, 1.6); v.scene.add(this.sweep);
    v.scene.add(this.word);
    let x = 0; const gap = 0.13;
    const letters: [string, (x: number, i: number) => number][] = [
      ['O', (x, i) => this.O(x, i, 18, 1)], ['D', (x, i) => this.D(x, i, 'gauge')], ['D', (x, i) => this.D(x, i, 'plain')], ['W', (x, i) => this.W(x, i)],
      ['O', (x, i) => this.O(x, i, 14, -1)], ['R', (x, i) => this.R(x, i)], ['L', (x, i) => this.L(x, i)], ['D', (x, i) => this.D(x, i, 'wheel')],
    ];
    letters.forEach(([, f], i) => { x += f(x, i) + gap; });
    this.width = x - gap;
    // each part's home (the assembly flies it in relative to this)
    for (const p of this.parts) { p.to.copy(p.g.position); p.rot.copy(p.g.rotation); }
    this.word.position.x = -this.width / 2; this.word.position.y = -0.55;
    // frame the word: fit the width with a margin, a slight look down so the depth shows
    const fov = THREE.MathUtils.degToRad(13), asp = cssW / cssH;
    const dist = Math.max((this.width * 1.04) / (2 * Math.tan(fov / 2) * asp), 1.5 / (2 * Math.tan(fov / 2)));
    v.cam.position.set(0, dist * 0.1, dist); v.cam.lookAt(0, 0.04, 0);
    this.done();
    v.onUpdate = (dt, t) => this.tick(dt, t);
  }

  // ---------------------------------------------------------------- parts
  private part(letter: number, heavy = false): THREE.Group { const g = new THREE.Group(); this.word.add(g); const k = this.parts.length; this.parts.push({ g, to: new THREE.Vector3(), rot: new THREE.Euler(), from: new THREE.Vector3(), fromRot: new THREE.Euler(), delay: letter * 0.11 + (k % 6) * 0.045, landed: true, heavy }); return g; }
  private rivetsOn(g: THREE.Group, pts: [number, number][], z: number) {
    if (!pts.length) return;
    const gs = pts.map(([x, y]) => { const s = new THREE.SphereGeometry(0.026, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); s.rotateX(Math.PI / 2); s.translate(x, y, z); return s; });
    g.add(new THREE.Mesh(mergeGeometries(gs), PBR.machined()));
  }
  /** a riveted bar from a to b (in the letter's plane), its rivets in a row down the middle */
  private bar(g: THREE.Group, x0: number, y0: number, x1: number, y1: number, t = T, mat: THREE.Material = PBR.steel(3), band = false) {
    const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    const b = new THREE.Mesh(new RoundedBoxGeometry(L + t * 0.0, t, DEP, 3, 0.03), mat);
    const h = new THREE.Group(); h.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); h.rotation.z = a; g.add(h); h.add(b);
    const pts: [number, number][] = []; const n = Math.max(1, Math.floor((L - 0.12) / 0.17));
    for (let i = 0; i <= n; i++) { const u = -L / 2 + 0.08 + (i / Math.max(1, n)) * (L - 0.16); pts.push([u, t * 0.28], [u, -t * 0.28]); }
    this.rivetsOn(h, pts, DEP / 2);
    if (band) { const s = new THREE.Mesh(new THREE.BoxGeometry(L * 0.0 + 0.05, t + 0.012, DEP + 0.012), PBR.orange()); void s; }
    return h;
  }
  private bolt(g: THREE.Object3D, x: number, y: number, r = 0.06, z = DEP / 2) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.35, r * 1.35, 0.02, 20), PBR.machined()); w.rotation.x = Math.PI / 2; w.position.set(x, y, z + 0.01); g.add(w);
    const h = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.06, 6), PBR.chrome()); h.rotation.x = Math.PI / 2; h.position.set(x, y, z + 0.05); g.add(h);
  }
  /** an upright: the letter's spine, riveted, the UNAA orange band across it */
  private upright(g: THREE.Group, x: number, h = 1) {
    this.bar(g, x, 0, x, h, T, PBR.steel(3));
    const band = new THREE.Mesh(new THREE.BoxGeometry(T + 0.014, 0.07, DEP + 0.014), PBR.orange()); band.position.set(x, 0.66, 0); g.add(band);
  }
  /** a bent pipe (an arc in the letter's plane) with bolted flanges at both ends */
  private pipe(g: THREE.Group, cx: number, cy: number, r: number, a0: number, a1: number, tube = 0.105, mat: THREE.Material = PBR.copper()) {
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const a = a0 + (a1 - a0) * (i / 24); return new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0); }));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, tube, 20, false), mat));
    for (const a of [a0, a1]) {
      const p = new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0), tng = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0);
      const f = new THREE.Mesh(new THREE.CylinderGeometry(tube * 1.5, tube * 1.5, 0.05, 24), PBR.machined()); f.position.copy(p); f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tng); g.add(f);
      for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.07, 6), PBR.chrome()); b.position.copy(p).add(new THREE.Vector3(0, 0, 1).applyAxisAngle(tng, (k / 4) * Math.PI * 2 + 0.4).multiplyScalar(tube * 1.25)); b.quaternion.copy(f.quaternion); g.add(b); }
    }
  }

  // ---------------------------------------------------------------- letters (each returns its width)
  private O(x: number, li: number, teeth: number, dir: number): number {
    const R = 0.5, root = 0.43, rin = 0.27;
    const g = this.part(li, true); g.position.set(x + R, 0.5, 0);
    const s = new THREE.Shape();
    const N = teeth * 4;
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, q = i % 4, rr = q === 1 || q === 2 ? R : root; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; if (i === 0) s.moveTo(px, py); else s.lineTo(px, py); }
    const hole = new THREE.Path(); hole.absarc(0, 0, rin, 0, Math.PI * 2, true); s.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(s, { depth: DEP, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2, curveSegments: 48 }); geo.translate(0, 0, -DEP / 2);
    const wheel = new THREE.Group(); g.add(wheel);
    wheel.add(new THREE.Mesh(geo, PBR.brass(3)));
    // bolt circle and lightening holes on the face
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; this.bolt(wheel, Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.03, DEP / 2 + 0.02); }
    // the bearing: outer race, balls, inner race
    const race = new THREE.Mesh(new THREE.TorusGeometry(rin, 0.03, 12, 64), PBR.chrome()); g.add(race);
    const balls = new THREE.Group(); g.add(balls);
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10), PBR.chrome()); b.position.set(Math.cos(a) * (rin - 0.055), Math.sin(a) * (rin - 0.055), 0); balls.add(b); }
    const inner = new THREE.Mesh(new THREE.TorusGeometry(rin - 0.11, 0.02, 10, 64), PBR.dark()); g.add(inner);
    this.spin.push({ o: wheel, axis: 'z', k: 0.35 * dir });
    this.balls.push({ g: balls, k: 0.17 * dir });
    return R * 2;
  }
  private D(x: number, li: number, extra: 'gauge' | 'plain' | 'wheel'): number {
    const up = this.part(li); this.upright(up, x + T / 2);
    const bow = this.part(li, true);
    const cx = x + 0.26, r = 0.38;
    this.bar(bow, x + T / 2, 0.12 + 0.0, cx, 0.12, T, PBR.steel(3));
    this.bar(bow, x + T / 2, 0.88, cx, 0.88, T, PBR.steel(3));
    this.pipe(bow, cx, 0.5, r, -Math.PI / 2, Math.PI / 2);
    this.bolt(up, x + T / 2, 0.12); this.bolt(up, x + T / 2, 0.88);
    if (extra === 'gauge') {
      const gg = this.part(li); gg.position.set(x + T / 2, 0.4, DEP / 2 + 0.03);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 32), PBR.brass()); body.rotation.x = Math.PI / 2; gg.add(body);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.082, 32), pbr({ tex: 'enamel_cream', metal: 0, rough: 0.5 })); face.position.z = 0.027; gg.add(face);
      const glass = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), pbr({ color: 0xffffff, metal: 0, rough: 0.02, opacity: 0.18, env: 2 })); glass.rotation.x = Math.PI / 2; glass.scale.z = 0.25; glass.position.z = 0.03; gg.add(glass);
      for (let k = 0; k < 7; k++) { const a = Math.PI * 1.2 - (k / 6) * Math.PI * 1.4; const tk = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.018, 0.002), PBR.dark()); tk.position.set(Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0.029); tk.rotation.z = a - Math.PI / 2; gg.add(tk); }
      const nd = new THREE.Group(); nd.position.z = 0.031; gg.add(nd);
      const n = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.07, 0.003), PBR.red()); n.position.y = 0.03; nd.add(n);
      this.needle = nd;
    }
    if (extra === 'wheel') {
      const wg = this.part(li); wg.position.set(cx + r + 0.02, 0.5, 0.0);
      const hand = new THREE.Group(); wg.add(hand); hand.rotation.y = Math.PI / 2;
      hand.add(new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 10, 32), PBR.red()));
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), PBR.chrome()); sp.rotation.z = (k / 3) * Math.PI; hand.add(sp); }
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 12), PBR.machined()); stem.rotation.z = Math.PI / 2; stem.position.x = -0.06; wg.add(stem);
      this.spin.push({ o: hand, axis: 'z', k: 0.25 });
    }
    return 0.26 + r + 0.11;
  }
  private W(x: number, li: number): number {
    const P = [[0.12, 1], [0.4, 0.0], [0.7, 0.62], [1.0, 0.0], [1.28, 1]].map(([a, b]) => [x + a, b]);
    for (let i = 0; i < 4; i++) { const g = this.part(li, true); const [a, b] = [P[i], P[i + 1]]; this.bar(g, a[0], a[1] + (b[1] > a[1] ? -0.0 : 0), b[0], b[1], 0.22, PBR.steel(3)); }
    const pins = this.part(li); for (const [px, py] of [P[1], P[2], P[3]]) this.bolt(pins, px, py + (py < 0.1 ? 0.08 : -0.04), 0.075);
    // the springs braced inside each V
    for (const [a, b, c] of [[P[0], P[1], P[2]], [P[2], P[3], P[4]]]) {
      const s = this.part(li);
      const p0 = new THREE.Vector3(a[0] + (b[0] - a[0]) * 0.42, a[1] + (b[1] - a[1]) * 0.42, 0), p1 = new THREE.Vector3(c[0] + (b[0] - c[0]) * 0.42, c[1] + (b[1] - c[1]) * 0.42, 0);
      const dir = p1.clone().sub(p0), L = dir.length(); dir.normalize();
      const helix = new THREE.CatmullRomCurve3(Array.from({ length: 141 }, (_, i) => { const t = i / 140; return new THREE.Vector3(Math.cos(t * Math.PI * 2 * 6) * 0.05, t * L - L / 2, Math.sin(t * Math.PI * 2 * 6) * 0.05); }));
      const m = new THREE.Mesh(new THREE.TubeGeometry(helix, 220, 0.015, 8, false), PBR.chrome());
      m.position.copy(p0).add(p1).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); s.add(m);
      for (const p of [p0, p1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12), PBR.machined()); e.position.copy(p); e.quaternion.copy(m.quaternion); s.add(e); }
    }
    return 1.4;
  }
  private R(x: number, li: number): number {
    const up = this.part(li); this.upright(up, x + T / 2);
    const bow = this.part(li, true);
    const cx = x + 0.3, cy = 0.73, r = 0.235;
    this.bar(bow, x + T / 2, 1 - T / 2, cx, 1 - T / 2, T, PBR.steel(3));
    this.bar(bow, x + T / 2, cy - r, cx, cy - r, T * 0.9, PBR.steel(3));
    this.pipe(bow, cx, cy, r, -Math.PI / 2, Math.PI / 2, 0.095);
    // the leg: a hydraulic piston (dark housing, chrome rod, a foot)
    const leg = this.part(li, true);
    const a = new THREE.Vector3(x + 0.36, cy - r - 0.05, 0), b = new THREE.Vector3(x + 0.86, 0.06, 0);
    const dir = b.clone().sub(a), L = dir.length(); dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const hous = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, L * 0.55, 24), PBR.dark()); hous.quaternion.copy(q); hous.position.copy(a).addScaledVector(dir, L * 0.275); leg.add(hous);
    for (const u of [0.04, 0.5]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.035, 24), PBR.machined()); c.quaternion.copy(q); c.position.copy(a).addScaledVector(dir, L * u); leg.add(c); }
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.022, 10, 20), PBR.machined()); eye.position.copy(a); leg.add(eye);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, L * 0.6, 16), PBR.chrome()); rod.quaternion.copy(q); const rodBase = a.clone().addScaledVector(dir, L * 0.65); rod.position.copy(rodBase); leg.add(rod);
    const foot = new THREE.Group(); const fb = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.1, DEP, 3, 0.025), PBR.steel(3)); foot.add(fb); foot.position.copy(b); leg.add(foot);
    this.bolt(foot, 0, 0, 0.04);
    this.pistons.push({ rod, foot, dir, base: rodBase.clone(), footBase: b.clone() });
    return 1.0;
  }
  private L(x: number, li: number): number {
    const up = this.part(li); this.upright(up, x + T / 2);
    const ft = this.part(li); this.bar(ft, x + T / 2, T / 2, x + 0.72, T / 2, T, PBR.steel(3));
    // the gusset in the corner
    const gs = this.part(li);
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.24, 0); sh.lineTo(0, 0.24); sh.closePath();
    const gg = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 });
    const gm = new THREE.Mesh(gg, PBR.brass(3)); gm.position.set(x + T - 0.01, T - 0.01, DEP / 2 - 0.02); gs.add(gm);
    for (const [bx, by] of [[0.05, 0.05], [0.15, 0.05], [0.05, 0.15]]) this.bolt(gs, x + T + bx, T + by, 0.022, DEP / 2 + 0.03);
    // the work lamp on top, in its cage, with its cable down the back
    const lp = this.part(li);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.06, 20), PBR.dark()); base.position.set(x + T / 2, 1.03, 0); lp.add(base);
    const bulbM = PBR.lamp(0xffb040, 2.5);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), bulbM); bulb.position.set(x + T / 2, 1.12, 0); lp.add(bulb);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; const w = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), PBR.machined()); w.position.set(x + T / 2 + Math.cos(a) * 0.075, 1.12, Math.sin(a) * 0.075); lp.add(w); }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.03, 20), PBR.dark()); cap.position.set(x + T / 2, 1.2, 0); lp.add(cap);
    const cable = new THREE.CatmullRomCurve3([new THREE.Vector3(x + T / 2 + 0.05, 1.03, -DEP / 2), new THREE.Vector3(x + T / 2 + 0.2, 0.8, -DEP / 2 - 0.04), new THREE.Vector3(x + T / 2 + 0.18, 0.45, -DEP / 2 - 0.05), new THREE.Vector3(x + 0.5, T + 0.04, -DEP / 2 - 0.02)]);
    lp.add(new THREE.Mesh(new THREE.TubeGeometry(cable, 40, 0.016, 8, false), PBR.rubber()));
    const light = new THREE.PointLight(0xffa040, 1.2, 2.2, 2); light.position.copy(bulb.position).add(new THREE.Vector3(0, 0, 0.15)); lp.add(light);
    this.lamp = { m: bulbM, l: light };
    return 0.74;
  }

  // ---------------------------------------------------------------- the reveal
  /** play the assembly: the parts fly in and clank into place */
  assemble() {
    this.assembled = false; this.at = 0; this.sounds = 0; this.run = 0;
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    for (const p of this.parts) {
      p.landed = false;
      p.from.set(rnd(-0.6, 0.6), rnd(0.5, 1.4) * (Math.random() < 0.5 ? 1 : -1), rnd(1.2, 3.2));
      p.fromRot.set(rnd(-1.2, 1.2), rnd(-1.4, 1.4), rnd(-1.6, 1.6));
      p.g.position.copy(p.to).add(p.from); p.g.rotation.set(p.rot.x + p.fromRot.x, p.rot.y + p.fromRot.y, p.rot.z + p.fromRot.z); p.g.scale.setScalar(0.001);
    }
    this.view.live = true;
  }
  /** everything in place now */
  done() { this.at = -1; this.assembled = true; for (const p of this.parts) { p.landed = true; p.g.position.copy(p.to); p.g.rotation.copy(p.rot); p.g.scale.setScalar(1); } }
  private tick(dt: number, t: number) {
    if (this.at >= 0) {
      this.at += dt;
      let all = true;
      for (const p of this.parts) {
        const k = (this.at - p.delay) / 0.42;
        if (k <= 0) { all = false; continue; }
        const e = easeBack(k);
        p.g.position.copy(p.to).addScaledVector(p.from, 1 - e);
        p.g.rotation.set(p.rot.x + p.fromRot.x * (1 - e), p.rot.y + p.fromRot.y * (1 - e), p.rot.z + p.fromRot.z * (1 - e));
        p.g.scale.setScalar(Math.min(1, 0.2 + k * 1.6));
        if (k >= 1 && !p.landed) { p.landed = true; if (this.sounds < 14) { this.sounds++; uiSfx(p.heavy ? 'metal' : 'clunk', p.heavy ? 0.32 : 0.22, 0.85 + Math.random() * 0.45); } }
        if (k < 1) all = false;
      }
      if (all) { this.at = -1; this.assembled = true; uiSfx('slam', 0.4, 0.9); uiSfx('metalClose', 0.3, 0.8); }
    }
    // the machinery runs once it is together
    const go = this.assembled ? 1 : 0;
    this.run += (go - this.run) * Math.min(1, dt * 1.5);
    for (const s of this.spin) s.o.rotation[s.axis] += dt * s.k * this.run;
    for (const b of this.balls) b.g.rotation.z += dt * b.k * this.run;
    for (const p of this.pistons) {
      const e = (Math.sin(t * 1.3) * 0.5 + 0.5) * 0.06 * this.run;
      p.rod.position.copy(p.base).addScaledVector(p.dir, e); p.foot.position.copy(p.footBase).addScaledVector(p.dir, e * 0.0);
      p.rod.position.addScaledVector(p.dir, -0.0);
    }
    if (this.needle) this.needle.rotation.z = 0.6 - 0.5 * this.run + Math.sin(t * 7) * 0.05 * this.run + Math.sin(t * 0.9) * 0.2 * this.run;
    if (this.lamp) { const f = this.assembled ? 1 + Math.sin(t * 2.2) * 0.12 + (Math.random() < 0.01 ? -0.6 : 0) : 0.2; this.lamp.m.emissiveIntensity = 2.5 * f; this.lamp.l.intensity = 1.2 * f; }
    // a light sweeps across the metal every 9 s
    const ph = (t % 9) / 1.6;
    if (ph < 1) { this.sweep.intensity = Math.sin(ph * Math.PI) * 6; this.sweep.position.set((ph - 0.5) * this.width * 1.3, 0.6, 1.2); } else this.sweep.intensity = 0;
  }
  dispose() { this.view.dispose(); }
}
