// HUD v8 · THE WORLD GLOBE (top left; replaces the sol dial, user direction). The run's own planet, rendered live at the
// screen's resolution in its own small renderer (planetHD: baked relief, seas, clouds, the air's halo, the night side's
// glow), turning as the planet really turns: one turn per sol, so it IS the clock. The sun stands fixed to the front
// left; the planet's spin puts the settlement under it at local noon, so the terminator always matches the game's time
// of day. The settlement is a pulsing amber pin (other settlements of the empire small cream pins), hidden on the far
// side at night. Stars behind; the frame is the HUD's housing well it sits in.
//   const g = new Globe8(css); el.append(g.cv); g.setWorld(planet, regionIndex); g.setTime(dayFraction, others?)
import * as THREE from 'three';
import type { Planet } from '../../world/planet';
import { planetHD, type PlanetHD } from '../title/planetHD';
import { onFrame } from '../kit/juice';
import { hudZoom } from './frame8';

const TILT = 0.38;               // the axis leans toward the viewer (the northern half shows)
const SUN_LON = -0.72;           // the subsolar meridian sits front left (3/4 day, a night crescent on the right)
const dpr = () => Math.max(1, Math.min(4, (devicePixelRatio || 1) * hudZoom()));

function pinTexture(col: string, glow: string): THREE.CanvasTexture {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d')!;
  const gr = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2); gr.addColorStop(0, glow); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  // a diamond pin with an ink rim and a lit core
  g.translate(S / 2, S / 2); g.rotate(Math.PI / 4);
  g.fillStyle = '#08090c'; g.fillRect(-11, -11, 22, 22);
  g.fillStyle = col; g.fillRect(-8, -8, 16, 16);
  g.fillStyle = 'rgba(255,255,240,.85)'; g.fillRect(-8, -8, 7, 7);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Globe8 {
  readonly cv: HTMLCanvasElement;
  private r: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  private p: PlanetHD | null = null; private world: Planet | null = null; private home = -1;
  private pin: THREE.Sprite; private pinMat: THREE.SpriteMaterial; private others: THREE.Sprite[] = []; private otherMat: THREE.SpriteMaterial;
  private stars: THREE.Points;
  private day = 0.3; private shownAng: number | null = null; private t = 0; private acc = 0; private dead = false; private stop: () => void;
  private sunLocal = new THREE.Vector3();
  constructor(readonly css: number) {
    const cv = this.cv = document.createElement('canvas'); cv.className = 'g8-globe';
    const d = dpr(); cv.width = Math.round(css * d); cv.height = Math.round(css * d); cv.style.width = cv.style.height = css + 'px';
    try {
      this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'low-power' });
      this.r.setPixelRatio(1); this.r.setSize(cv.width, cv.height, false); this.r.outputColorSpace = THREE.SRGBColorSpace;
      this.r.setClearColor(0x04060c, 1);
    } catch (e) { console.warn('hud globe: no WebGL', e); this.r = null; }
    this.cam.position.set(0, 0, 3.45); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix();
    // stars, a few bright ones
    const n = 140, P = new Float32Array(n * 3); let s = 9127;
    const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) P.set([(rnd() - 0.5) * 22, (rnd() - 0.5) * 22, -14], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(P, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x8f9cb8, size: Math.max(1, d * 0.9), sizeAttenuation: false }));
    this.scene.add(this.stars);
    this.pinMat = new THREE.SpriteMaterial({ map: pinTexture('#ffb02a', 'rgba(255,190,80,.75)'), depthTest: true, depthWrite: false, transparent: true });
    this.otherMat = new THREE.SpriteMaterial({ map: pinTexture('#f2ead2', 'rgba(220,230,255,.45)'), depthTest: true, depthWrite: false, transparent: true });
    this.pin = new THREE.Sprite(this.pinMat); this.pin.scale.setScalar(0.2); this.pin.renderOrder = 5; this.pin.visible = false;
    this.stop = onFrame((dt) => { this.frame(dt); return !this.dead; });
  }
  get ok() { return !!this.r; }
  /** the world and the settlement's region (its index in planet.regions) */
  setWorld(p: Planet, home: number, others: number[] = []) {
    if (!this.r) return;
    if (this.world?.seed !== p.seed) {
      this.world = p;
      if (this.p) { this.scene.remove(this.p.group); this.p.dispose(); }
      try { this.p = planetHD(this.r, p, { gb: false, size: 512, segs: 64, expo: 1.0, bump: 7 }); }
      catch (e) { console.warn('hud globe: planet', e); this.p = null; return; }
      this.scene.add(this.p.group);
      this.p.group.add(this.pin);
      this.shownAng = null;
    }
    this.home = home;
    const R = p.regions[home];
    if (R) { this.pin.position.copy(new THREE.Vector3(...R.c).normalize().multiplyScalar(1.03)); this.pin.visible = true; } else this.pin.visible = false;
    for (const o of this.others) o.removeFromParent();
    this.others = others.filter((i) => i !== home && p.regions[i]).map((i) => { const sp = new THREE.Sprite(this.otherMat); sp.scale.setScalar(0.13); sp.renderOrder = 4; sp.position.copy(new THREE.Vector3(...p.regions[i].c).normalize().multiplyScalar(1.02)); this.p?.group.add(sp); return sp; });
  }
  /** the day fraction of the game clock (0 = midnight); local hour = (day + 0.25) % 1 * 24 as the HUD shows it */
  setTime(day: number) { this.day = day; }
  /** the planet's spin for a local hour at the settlement (radians about its axis) */
  private spinFor(hour: number): number {
    const R = this.world?.regions[this.home], c = R ? new THREE.Vector3(...R.c).normalize() : new THREE.Vector3(0, 0, 1);
    const lon = Math.atan2(c.x, c.z);
    // afternoon lies east of the subsolar meridian (the direction of the spin, to the right on screen)
    return SUN_LON + ((hour - 12) / 24) * Math.PI * 2 - lon;
  }
  private frame(dt: number) {
    if (!this.r || !this.p || !this.cv.isConnected) return;
    this.t += dt; this.acc -= dt;
    if (this.acc > 0) return; this.acc = 1 / 30;
    const hour = (((this.day + 0.25) % 1) + 1) % 1 * 24;
    let goal = this.spinFor(hour);
    // ease into the clock's angle the shortest way (a time skip swings it round instead of snapping)
    if (this.shownAng === null) this.shownAng = goal;
    else { while (goal - this.shownAng > Math.PI) goal -= Math.PI * 2; while (goal - this.shownAng < -Math.PI) goal += Math.PI * 2; this.shownAng += (goal - this.shownAng) * Math.min(1, dt * 8 + 0.12); }
    const g = this.p.group;
    g.rotation.set(TILT, this.shownAng, 0, 'XYZ');
    // the sun: fixed front left in the planet's untilted frame, then leaned with the axis (the terminator stays true)
    this.sunLocal.set(Math.sin(SUN_LON), 0.08, Math.cos(SUN_LON)).normalize().applyAxisAngle(new THREE.Vector3(1, 0, 0), TILT);
    this.p.sun.copy(this.sunLocal);
    // the home pin pulses
    const k = 0.17 + Math.sin(this.t * 4) * 0.035; this.pin.scale.setScalar(k);
    this.p.update(dt, this.t);
    this.r.render(this.scene, this.cam);
  }
  /** is the settlement on the side facing the viewer (for the caption) */
  homeVisible(): boolean {
    if (!this.p || !this.pin.visible) return false;
    const w = this.pin.getWorldPosition(new THREE.Vector3());
    return w.z > 0.15;
  }
  dispose() {
    this.dead = true; this.stop();
    this.p?.dispose(); this.stars.geometry.dispose(); (this.stars.material as THREE.Material).dispose();
    this.pinMat.map?.dispose(); this.pinMat.dispose(); this.otherMat.map?.dispose(); this.otherMat.dispose();
    this.r?.dispose(); this.r?.forceContextLoss?.(); this.r = null;
  }
}
