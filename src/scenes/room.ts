// THE SPLICE LAB ROOM (src/scenes): one dressed 3D lab that both the breeding scene and the implant scene play in.
// The shell is built from the material library's pixel textures (concrete floor with grate bands and drains, painted
// steel wall panels with vents and signs, a joisted ceiling with lamp strips, wall pipes); the machines are the v9
// Blender models (bio_* : sampler, sequencer, splice rig, nest, implant table, research desk; the lab pieces from
// tools/blender/models/bio_lab.py: incubator, two cradles, two gantry rails, two gantry arms, the lever console) and
// the furniture kit's lab props. Physics: hoses hang as verlet chains from the rails' drop ports (an arm drags its own
// hose), fluid sloshes in the vats on springs and bubbles, the cradles' jaws are sprung, the arms reach by IK.
//   const L = new LabRoom(stage); L.arm[0].reach(p); L.cradle[0].shut(true); L.vat.slosh(kx, kz); L.update(dt)
import * as THREE from 'three';
import { ModelBuilder } from '../limbo/gfx/modelBuilder';
import { worldMaterial } from '../limbo/gfx/materials';
import { registerAllTextures } from '../limbo/gfx/textures/index';
import { buildObjGeometry } from '../limbo/world/objects';
import '../limbo/content/textures/materials';
import '../limbo/content/furniture/b_lab';
import '../limbo/content/furniture/b_industrial';
import { placeGlb, glbInfo } from '../models/glb';
import { gbuf, GN_DECL, F_EMIT } from '../gfx/gbuf';
import { Rope, Spring1 } from './verlet';
import type { Stage } from './stage';

export const X0 = -9.5, X1 = 9.5, Z0 = -6.2, Z1 = 6, H = 5.6;
/** where things stand (world metres; the camera looks from +z) */
export const AT = {
  rig: new THREE.Vector3(0, 0, -0.9), console: new THREE.Vector3(1.55, 0, 1.35), rack: new THREE.Vector3(-1.45, 0, 1.25),
  cradle: [new THREE.Vector3(-3.5, 0, 0.1), new THREE.Vector3(3.5, 0, 0.1)],
  incubator: new THREE.Vector3(6.9, 0, -0.9), nest: new THREE.Vector3(6.4, 0, 2.4),
  table: new THREE.Vector3(-7.0, 0, 0.2), sequencer: new THREE.Vector3(-3.8, 0, -4.6), sampler: new THREE.Vector3(-6.4, 0, -4.4),
  desk: new THREE.Vector3(3.8, 0, -4.9), railY: H - 0.95, railZ: [-0.75, 0.05],
};
const _v = new THREE.Vector3();

// ------------------------------------------------------------------------------------------------ the fluid
const VAT_V = 'varying vec3 vP; varying vec3 vN; varying vec2 vUv; void main(){ vUv = uv; vN = normal; vP = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.0); }';
const VAT_F = GN_DECL + `uniform vec3 uCol; uniform float uT, uLvl, uSx, uSz, uK; uniform vec3 uC; varying vec3 vP; varying vec3 vN; varying vec2 vUv;
void main(){
  // the surface tilts with the slosh; above it the column is empty
  float surf = uLvl + uSx * (vP.x - uC.x) + uSz * (vP.z - uC.z) + sin(uT * 3.0 + vP.x * 9.0) * 0.008;
  if (vP.y > surf) discard;
  float depth = clamp((surf - vP.y) / 2.0, 0.0, 1.0);
  // pixel-stepped caustic bands drifting up
  vec2 q = floor(vec2(atan(vP.z - uC.z, vP.x - uC.x) * 12.0, vP.y * 24.0));
  float c = fract(sin(dot(q + floor(uT * 4.0) * vec2(0.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453);
  float band = step(0.93, c) * 0.6 + step(0.5, fract(vP.y * 3.0 - uT * 0.4)) * 0.08;
  float rim = pow(1.0 - abs(dot(normalize(vN), vec3(0.0, 0.0, 1.0))), 2.0) * 0.4;
  float top = smoothstep(0.05, 0.0, surf - vP.y) * 0.9;
  vec3 col = uCol * (0.35 + 0.45 * (1.0 - depth) + band + rim) + vec3(top) * uCol * 1.5;
  float a = (0.55 + 0.3 * depth) * uK;
  gl_FragColor = vec4(col * a, a);
  gNormal = vec4(0.0);
}`;
/** a fluid column inside a glass: level, slosh (two springs on the surface tilt), bubbles rising */
export class Vat {
  readonly mat: THREE.ShaderMaterial; readonly mesh: THREE.Mesh;
  sx = new Spring1(0, 30, 2.2); sz = new Spring1(0, 30, 2.2);
  level: number; goal: number; bubbles = 0.4;
  private t = 0; private bub: { m: THREE.Mesh; v: number }[] = [];
  constructor(readonly st: Stage, readonly c: THREE.Vector3, readonly r: number, readonly y0: number, readonly y1: number, col: number, level = 0.85) {
    this.level = this.goal = level;
    this.mat = st.own(new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(col) }, uT: { value: 0 }, uLvl: { value: 0 }, uSx: { value: 0 }, uSz: { value: 0 }, uK: { value: 1 }, uC: { value: c } }, vertexShader: VAT_V, fragmentShader: VAT_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(st.own(new THREE.CylinderGeometry(r, r, y1 - y0, 20, 8, false)), this.mat);
    this.mesh.position.set(c.x, (y0 + y1) / 2, c.z); this.mesh.renderOrder = 2;
    st.scene.add(this.mesh);
    const bg = st.own(new THREE.SphereGeometry(1, 5, 4)), bm = st.own(gbuf(new THREE.MeshBasicMaterial({ color: new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.6), toneMapped: false }), F_EMIT));
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(bg, bm); m.visible = false; st.scene.add(m); this.bub.push({ m, v: 0 }); }
  }
  slosh(kx: number, kz: number) { this.sx.v += kx; this.sz.v += kz; }
  surfaceY() { return this.y0 + (this.y1 - this.y0) * this.level; }
  update(dt: number) {
    this.t += dt;
    this.level += (this.goal - this.level) * Math.min(1, dt * 1.2);
    this.sx.step(dt); this.sz.step(dt);
    const u = this.mat.uniforms; u.uT.value = this.t; u.uLvl.value = this.surfaceY(); u.uSx.value = this.sx.x; u.uSz.value = this.sz.x;
    for (const b of this.bub) {
      if (!b.m.visible) { if (Math.random() < this.bubbles * dt * 3 && this.level > 0.05) { const a = Math.random() * 6.28, rr = Math.random() * this.r * 0.8; b.m.position.set(this.c.x + Math.cos(a) * rr, this.y0 + 0.05, this.c.z + Math.sin(a) * rr); b.m.scale.setScalar(0.012 + Math.random() * 0.025); b.v = 0.3 + Math.random() * 0.5; b.m.visible = true; } continue; }
      b.m.position.y += b.v * dt; b.m.position.x += Math.sin(this.t * 7 + b.v * 20) * 0.002;
      if (b.m.position.y > this.surfaceY() - 0.02) b.m.visible = false;
    }
  }
}

// ------------------------------------------------------------------------------------------------ the arm
/** a gantry arm: the trolley slides on its rail, the turret yaws, a two-link IK reaches the tool point down to a goal */
export class Arm {
  readonly holder: THREE.Group; tip = new THREE.Vector3();
  private n: Record<string, THREE.Object3D | undefined> = {};
  goal = new THREE.Vector3(); cur = new THREE.Vector3(); private x = new Spring1(0, 40, 9);
  private U = 1.05; private F = 0.95; private HD = 0.38; private sh = 0.82 + 0.53 - 0.53;
  constructor(st: Stage, readonly railZ: number, x: number, readonly lo: number, readonly hi: number) {
    this.holder = placeGlb(st.scene, 'bio_arm', { x, y: AT.railY, z: railZ });
    this.x.x = this.x.goal = x;
    this.goal.set(x, AT.railY - 2.6, railZ); this.cur.copy(this.goal);
    (this.holder.userData.ready as Promise<THREE.Object3D | null>).then((c) => { if (!c) return; for (const k of ['turret', 'upper', 'fore', 'head', 'tip']) this.n[k] = c.getObjectByName(k) ?? undefined; });
  }
  /** reach the tool point to p (world); the head points down */
  reach(p: THREE.Vector3) { this.goal.copy(p); }
  rest() { this.goal.set(this.x.goal, AT.railY - 2.5, this.railZ + 0.1); }
  update(dt: number) {
    this.cur.lerp(this.goal, Math.min(1, dt * 3.2));
    this.x.goal = Math.max(this.lo, Math.min(this.hi, this.cur.x));
    this.holder.position.x = this.x.step(dt);
    const { turret, upper, fore, head, tip } = this.n;
    if (!turret || !upper || !fore || !head) return;
    // the shoulder in world space, the wrist the head's length above the goal
    const S = _v.set(this.holder.position.x, AT.railY - 0.82, this.railZ);
    const dx = this.cur.x - S.x, dz = this.cur.z - S.z, r = Math.hypot(dx, dz), h = S.y - (this.cur.y + this.HD);
    turret.rotation.y = r > 0.02 ? Math.atan2(dx, dz) : turret.rotation.y;
    const d = Math.min(this.U + this.F - 1e-3, Math.max(0.15, Math.hypot(r, h)));
    const ce = (d * d - this.U * this.U - this.F * this.F) / (2 * this.U * this.F), e = Math.acos(Math.max(-1, Math.min(1, ce)));
    const a = Math.atan2(r, h), b = Math.atan2(this.F * Math.sin(e), this.U + this.F * Math.cos(e));
    const p1 = a + b, p2 = -e;
    upper.rotation.x = -p1; fore.rotation.x = -p2; head.rotation.x = p1 + p2;
    if (tip) tip.getWorldPosition(this.tip);
    void this.sh;
  }
}

// ------------------------------------------------------------------------------------------------ the cradle
export class Cradle {
  readonly holder: THREE.Group; jaws: THREE.Object3D[] = [];
  readonly k = new Spring1(1, 260, 9); shut = false; port = new THREE.Vector3();
  constructor(st: Stage, at: THREE.Vector3, yaw: number) {
    this.holder = placeGlb(st.scene, 'bio_cradle', { x: at.x, z: at.z, ry: yaw });
    const pi = glbInfo('bio_cradle')?.nodes.port?.at ?? [-1, 1.98, -0.6];
    this.holder.updateMatrixWorld(true); this.port.set(pi[0], pi[1], pi[2]).applyMatrix4(this.holder.matrixWorld);
    (this.holder.userData.ready as Promise<THREE.Object3D | null>).then((c) => { if (!c) return; this.jaws = [c.getObjectByName('jaw0'), c.getObjectByName('jaw1')].filter(Boolean) as THREE.Object3D[]; });
  }
  get bedY() { return (glbInfo('bio_cradle')?.nodes.beast?.at[1] ?? 0.42); }
  /** snap the jaws shut (true) or swing them open */
  set(shut: boolean) { this.shut = shut; this.k.goal = shut ? -0.3 : 1; }
  update(dt: number) {
    const k = this.k.step(dt), open = 0.62;
    if (this.jaws[0]) this.jaws[0].rotation.x = -k * open;
    if (this.jaws[1]) this.jaws[1].rotation.x = k * open;
  }
}

// ------------------------------------------------------------------------------------------------ the room
export class LabRoom {
  readonly arm: Arm[]; readonly cradle: Cradle[]; readonly ropes: Rope[] = [];
  readonly vat: Vat; readonly vats: Vat[] = [];
  incubator: THREE.Group; glass: THREE.Object3D | null = null; lid: THREE.Object3D | null = null;
  rig: THREE.Group; drum: THREE.Object3D | null = null; injector: THREE.Object3D | null = null;
  console: THREE.Group; lever: THREE.Object3D | null = null; table: THREE.Group;
  private lamps: { l: THREE.PointLight; base: number; f: number }[] = [];
  private hazes: THREE.ShaderMaterial[] = [];
  private t = 0; private ceil: THREE.Mesh | null = null;
  constructor(readonly st: Stage) {
    registerAllTextures();
    this.mat = worldMaterial({ noVis: true, noFog: true, noGrid: true });
    this.shell();
    this.props();
    const S = st.scene;
    // the bio machines (v9 models)
    this.rig = placeGlb(S, 'bio_splice_rig', { x: AT.rig.x, z: AT.rig.z });
    (this.rig.userData.ready as Promise<THREE.Object3D | null>).then((c) => { this.drum = c?.getObjectByName('part1') ?? null; this.injector = c?.getObjectByName('part0') ?? null; });
    placeGlb(S, 'bio_sequencer', { x: AT.sequencer.x, z: AT.sequencer.z });
    placeGlb(S, 'bio_sampler', { x: AT.sampler.x, z: AT.sampler.z, ry: 0.25 });
    placeGlb(S, 'bio_nest', { x: AT.nest.x, z: AT.nest.z, ry: -0.5 });
    this.table = placeGlb(S, 'bio_implant_table', { x: AT.table.x, z: AT.table.z, ry: 0 });
    placeGlb(S, 'bio_research_desk', { x: AT.desk.x, z: AT.desk.z, ry: 0 });
    placeGlb(S, 'prop_crate_vials', { x: AT.rack.x - 0.9, z: AT.rack.z + 0.9, ry: 0.4 });
    placeGlb(S, 'prop_shelf', { x: X0 + 0.5, z: -2.4, ry: Math.PI / 2 });
    placeGlb(S, 'prop_shelf', { x: X1 - 0.5, z: 3.6, ry: -Math.PI / 2 });
    this.console = placeGlb(S, 'bio_console', { x: AT.console.x, z: AT.console.z, ry: -0.35 });
    (this.console.userData.ready as Promise<THREE.Object3D | null>).then((c) => { this.lever = c?.getObjectByName('lever') ?? null; });
    this.incubator = placeGlb(S, 'bio_incubator', { x: AT.incubator.x, z: AT.incubator.z });
    (this.incubator.userData.ready as Promise<THREE.Object3D | null>).then((c) => { this.glass = c?.getObjectByName('glass') ?? null; this.lid = c?.getObjectByName('lid') ?? null; });
    this.vat = new Vat(st, AT.incubator.clone(), 0.69, 0.5, 2.5, 0x3ad8b0, 0.86);
    // two nutrient vats on the back wall (small incubators, amber and violet)
    for (const [x, col] of [[6.2, 0xe0a040], [7.9, 0xa070e0]] as [number, number][]) {
      placeGlb(S, 'bio_incubator', { x, z: Z0 + 1.1, s: 0.55 });
      this.vats.push(new Vat(st, new THREE.Vector3(x, 0, Z0 + 1.1), 0.69 * 0.55, 0.5 * 0.55, 2.5 * 0.55, col, 0.6 + Math.random() * 0.3));
    }
    this.vats.push(this.vat);
    this.cradle = [new Cradle(st, AT.cradle[0], 0), new Cradle(st, AT.cradle[1], Math.PI)];
    // the gantry: two rails end to end on staggered lines, an arm on each
    placeGlb(S, 'bio_gantry', { x: -3.2, y: AT.railY, z: AT.railZ[0] });
    placeGlb(S, 'bio_gantry', { x: 3.2, y: AT.railY, z: AT.railZ[1] });
    this.arm = [new Arm(st, AT.railZ[0], -3.5, -9, 2.6), new Arm(st, AT.railZ[1], 3.5, -2.6, 9)];
    this.hoses();
    this.lights();
  }
  private mat!: THREE.Material;
  private mesh(mb: ModelBuilder) { const m = new THREE.Mesh(this.st.own(mb.build()), this.mat); m.castShadow = true; m.receiveShadow = true; this.st.scene.add(m); return m; }
  private obj(key: string, x: number, z: number, ry = 0, y = 0, s = 1) {
    const g = buildObjGeometry(key); if (!g) return null;
    const m = new THREE.Mesh(g, this.mat); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(s); m.castShadow = true; m.receiveShadow = true; this.st.scene.add(m); return m;
  }
  private shell() {
    const mb = new ModelBuilder();
    // floor: concrete, a grate walkway band along the machines, drains and service plates, hazard edging
    mb.box((X0 + X1) / 2, -0.1, (Z0 + Z1) / 2, X1 - X0, 0.1, Z1 - Z0, 'concrete', { bevel: false });
    for (let x = Math.ceil(X0) + 1; x < X1 - 1; x++) for (const z of [1.4, 2.4]) mb.box(x + 0.5, 0, z, 0.98, 0.012, 0.98, 'q_floor_grate', { fit: { top: true }, bevel: false });
    for (const [x, z] of [[-5.2, 3.6], [0, 3.6], [5.0, 4.2], [-1.8, -3.0], [1.6, -3.2]]) mb.box(x, 0, z, 0.9, 0.015, 0.9, 'q_manhole', { fit: { top: true }, bevel: false });
    const wall = (ax: number, az: number, bx: number, bz: number) => {
      const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 1.6), dx = (bx - ax) / n, dz = (bz - az) / n, ang = Math.atan2(bz - az, bx - ax);
      for (let i = 0; i < n; i++) {
        mb.push().translate(ax + dx * (i + 0.5), 0, az + dz * (i + 0.5)).rotateY(-ang);
        mb.box(0, 0, 0, L / n, 0.9, 0.12, 'metal_dark', { bevel: false });
        mb.box(0, 0.9, 0, L / n - 0.02, 2.4, 0.08, 'metal_painted_green', { uvOffset: [i * 1.7, 0], bevel: false });
        mb.box(0, 3.3, 0, L / n - 0.02, H - 3.3, 0.08, 'metal_sheet', { uvOffset: [i * 0.9, 0.3], bevel: false });
        mb.box(L / n / 2, 0, 0.06, 0.12, H, 0.1, 'metal_grey');
        mb.box(0, 3.26, 0.06, L / n, 0.08, 0.06, 'metal_brass');
        if (i % 3 === 1) mb.box(0, 2.55, 0.05, 0.62, 0.6, 0.03, 'q_vent_wall', { fit: { south: true }, bevel: false });
        if (i % 4 === 2) mb.box(0, 1.6, 0.05, 0.46, 0.34, 0.02, i % 8 === 2 ? 'q_hv_sign' : 'q_caution_sign', { fit: { south: true }, bevel: false });
        mb.pop();
      }
    };
    wall(X0, Z0, X1, Z0); wall(X1, Z0, X1, Z1); wall(X0, Z1, X0, Z0);
    this.mesh(mb);
    // the ceiling is its own mesh: the high shots (the overview) cut it away
    const cb = new ModelBuilder();
    cb.box(0, H, (Z0 + Z1) / 2, X1 - X0, 0.12, Z1 - Z0, 'ceil_concrete', { bevel: false });
    for (const z of [-4.4, -2.0, 2.0, 4.4]) cb.box(0, H - 0.3, z, X1 - X0, 0.3, 0.2, 'metal_dark');
    for (const z of [-3.2, 3.2]) for (const x of [-6, -2, 2, 6]) cb.box(x, H - 0.42, z, 1.4, 0.06, 0.18, 'q_lamp_strip', { emissive: 1.4 });
    this.ceil = this.mesh(cb);
    const pb = new ModelBuilder();
    for (const [y, r, t] of [[4.5, 0.09, 'metal_rusty'], [4.28, 0.05, 'plastic_yellow'], [4.08, 0.1, 'metal_grey']] as [number, number, string][]) {
      pb.cylinderX(0, y, Z0 + 0.25, r, X1 - X0 - 0.4, 8, t);
      for (let x = X0 + 0.9; x < X1; x += 1.6) pb.box(x, y - r - 0.04, Z0 + 0.18, 0.06, 0.08, 0.16, 'metal_dark');
    }
    pb.cylinder(X1 - 0.3, 0.3, Z0 + 0.42, 0.08, 4.2, 8, 'metal_rusty'); pb.cylinder(X0 + 0.3, 0.3, Z0 + 0.42, 0.06, 4.2, 8, 'plastic_yellow');
    this.mesh(pb);
  }
  private props() {
    this.obj('crt_bank', -0.6, Z0 + 0.55, 0); this.obj('server_rack', -2.0, Z0 + 0.5, 0); this.obj('server_rack', 0.9, Z0 + 0.5, 0);
    this.obj('tape_mainframe', 1.9, Z0 + 0.6, 0);
    this.obj('specimen_tank', X0 + 0.7, 2.4, Math.PI / 2); this.obj('specimen_tank', X0 + 0.7, 4.0, Math.PI / 2);
    this.obj('lab_bench', X1 - 0.7, -3.4, -Math.PI / 2); this.obj('centrifuge', X1 - 0.7, -3.0, -Math.PI / 2, 0.92);
    this.obj('lab_cabinet', X1 - 0.5, 1.4, -Math.PI / 2); this.obj('cryo_pod', X0 + 0.9, -0.2, Math.PI / 2);
    this.obj('electrical_cabinet', X0 + 0.45, -4.6, Math.PI / 2); this.obj('pipes_cluster', X1 - 0.35, -5.0, -Math.PI / 2);
    this.obj('hazard_barrier', -4.8, 5.3, 0.15); this.obj('hazard_barrier', 2.4, 5.5, -0.1);
    // the vial rack's stand: a steel table at the rig's front left
    const mb = new ModelBuilder(), r = AT.rack;
    mb.box(r.x, 0.86, r.z, 0.9, 0.05, 0.55, 'metal_brushed');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(r.x + sx * 0.4, 0, r.z + sz * 0.23, 0.05, 0.86, 0.05, 'metal_dark');
    mb.box(r.x, 0.3, r.z, 0.84, 0.03, 0.5, 'q_floor_grate', { bevel: false });
    // the vial rail in front of the rig: a chrome bar on two posts, a stop at each end
    const y = 1.22, z = AT.rig.z + 1.05;
    mb.cylinderX(AT.rig.x, y, z, 0.025, 2.8, 8, 'metal_brushed');
    for (const sx of [-1, 1]) { mb.box(AT.rig.x + sx * 1.35, 0, z, 0.08, y, 0.08, 'metal_dark'); mb.box(AT.rig.x + sx * 1.42, y, z, 0.05, 0.1, 0.1, 'metal_dark'); }
    this.mesh(mb);
  }
  /** the vial rail: its height and depth (vial carriers ride it) */
  static RAIL = { y: 1.22, z: AT.rig.z + 1.05, x0: AT.rig.x - 1.3, x1: AT.rig.x + 1.3 };
  private hoses() {
    const st = this.st, cx = [-3.2, 3.2];
    // a hose hangs from the rail's drop port nearest x (ports every 10.2 / 7 m from 5.1 m left of the rail's middle)
    const P = (k: number, x: number) => { const i = Math.max(0, Math.min(7, Math.round((x - cx[k] + 5.1) / (10.2 / 7)))), px = cx[k] - 5.1 + (i * 10.2) / 7; return () => new THREE.Vector3(px, AT.railY - 0.47, AT.railZ[k] - 0.14); };
    const add = (a: () => THREE.Vector3, b: (() => THREE.Vector3) | null, n: number, len: number, r: number, col: number, stripe: number) => { const rp = new Rope(a, b, n, len, r, col, stripe); st.scene.add(rp.mesh); this.ropes.push(rp); return rp; };
    // each cradle's back post to the rail, the rig's gantry, the incubator lid's three ports, the console
    add(P(0, -4.6), () => this.cradle[0].port.clone(), 14, 3.2, 0.04, 0x2a2c2a, 0xc8a040);
    add(P(1, 4.6), () => this.cradle[1].port.clone(), 14, 3.2, 0.04, 0x2a2c2a, 0xc8a040);
    add(P(0, -1.0), () => new THREE.Vector3(AT.rig.x - 0.6, 2.25, AT.rig.z - 0.42), 12, 2.6, 0.045, 0x8a2a20, 0x2a2a2a);
    add(P(1, 1.2), () => new THREE.Vector3(AT.rig.x + 0.6, 2.25, AT.rig.z - 0.42), 12, 2.6, 0.035, 0x2a4a8a, 0xe0e0d0);
    for (let k = 0; k < 3; k++) { const a = (Math.PI * 2 * k) / 3 + 0.3; add(P(1, 5.6 + k * 0.7), () => new THREE.Vector3(AT.incubator.x + Math.cos(a) * 0.38, 3.0, AT.incubator.z + Math.sin(a) * 0.38), 12, 2.4, 0.04, k === 1 ? 0x2a6a5a : 0x2a2c2a, 0x5ef0d0); }
    add(P(1, 2.2), () => new THREE.Vector3(AT.console.x - 0.1, 1.05, AT.console.z - 0.2), 14, 4.4, 0.03, 0x2a2c2a, 0xd8c020);
    // the arms' own hoses (dragged along as they move) and a few loose cables that just hang and swing
    this.armHose = [add(P(0, -2.0), () => this.arm[0].tip.clone().add(new THREE.Vector3(0, 0.6, 0)), 16, 3.4, 0.03, 0x1a1c1c, 0xe05030), add(P(1, 2.6), () => this.arm[1].tip.clone().add(new THREE.Vector3(0, 0.6, 0)), 16, 3.4, 0.03, 0x1a1c1c, 0xe05030)];
    for (const [k, x, len] of [[0, -6.4, 2.4], [0, -0.4, 1.6], [1, 0.8, 2.0], [1, 6.0, 1.8], [0, -8.2, 2.8]] as [number, number, number][]) add(P(k, x), null, 10, len, 0.022, 0x161818, 0x808080);
  }
  armHose: Rope[] = [];
  private lights() {
    const S = this.st.scene;
    S.add(new THREE.HemisphereLight(0x8aa4b8, 0x221c18, 0.55));
    const spot = (x: number, z: number, tx: number, tz: number, col: number, k: number, ang = 0.55) => {
      const l = new THREE.SpotLight(col, k, 9, ang, 0.55, 1.2); l.position.set(x, H - 0.5, z); l.target.position.set(tx, 0.6, tz); S.add(l, l.target); this.haze(x, z, tx, tz, col);
      return l;
    };
    spot(AT.cradle[0].x, AT.cradle[0].z + 0.8, AT.cradle[0].x, AT.cradle[0].z, 0xdfe8ff, 42);
    spot(AT.cradle[1].x, AT.cradle[1].z + 0.8, AT.cradle[1].x, AT.cradle[1].z, 0xdfe8ff, 42);
    spot(AT.rig.x, AT.rig.z + 1.2, AT.rig.x, AT.rig.z + 0.2, 0xffe2b8, 40);
    spot(AT.table.x + 0.2, AT.table.z + 1.0, AT.table.x, AT.table.z, 0xe8f0ff, 40);
    spot(AT.nest.x - 0.3, AT.nest.z + 0.6, AT.nest.x, AT.nest.z, 0xffd8a0, 30);
    const pt = (x: number, y: number, z: number, col: number, k: number, d: number, f = 0) => { const l = new THREE.PointLight(col, k, d, 1.6); l.position.set(x, y, z); S.add(l); this.lamps.push({ l, base: k, f }); return l; };
    this.tankLight = pt(AT.incubator.x, 1.6, AT.incubator.z + 0.2, 0x3ad8b0, 14, 6, 0.08);
    pt(X0 + 1.2, 3.6, 0, 0xffb060, 10, 8); pt(X1 - 1.2, 3.6, 0.5, 0xffb060, 9, 8); pt(0, 3.8, Z0 + 1.2, 0x80a8ff, 8, 9, 0.04);
    pt(AT.sequencer.x, 2.2, AT.sequencer.z + 1, 0x60ffc0, 5, 4, 0.1);
    this.weld = pt(0, -10, 0, 0xbfe4ff, 0, 5);
  }
  tankLight!: THREE.PointLight; weld!: THREE.PointLight;
  private haze(x: number, z: number, tx: number, tz: number, col: number) {
    const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
    const F = GN_DECL + `uniform vec3 uCol; uniform float uT; varying vec2 vUv; void main(){ float a = pow(vUv.y, 1.6) * pow(max(1.0 - abs(vUv.x - 0.5) * 2.0, 0.0), 1.4) * 0.07;
      float mote = step(0.985, fract(sin(floor(vUv.x * 90.0) * 12.9898 + floor((vUv.y + uT * 0.02) * 60.0) * 78.233) * 43758.5453)); a *= 0.85 + 0.4 * mote; gl_FragColor = vec4(uCol * a, a); gNormal = vec4(0.0); }`;
    const m = this.st.own(new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(col) }, uT: { value: 0 } }, vertexShader: V, fragmentShader: F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.hazes.push(m);
    const top = new THREE.Vector3(x, H - 0.5, z), bot = new THREE.Vector3(tx, 0.2, tz), len = top.distanceTo(bot);
    for (const r of [0, Math.PI / 2]) {
      const pl = new THREE.Mesh(this.st.own(new THREE.PlaneGeometry(2.2, len)), m);
      pl.position.copy(top).lerp(bot, 0.5); pl.lookAt(bot); pl.rotateX(Math.PI / 2); pl.rotateY(r);
      this.st.scene.add(pl);
    }
  }
  /** a shove on every hose near p (a clamp slamming, an arm jerking) */
  shake(p: THREE.Vector3, k: number) { for (const r of this.ropes) { const d = r.p[Math.floor(r.p.length / 2)].distanceTo(p); if (d < 4) r.kick(new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2).multiplyScalar(k * (1 - d / 4))); } }
  update(dt: number) {
    this.t += dt;
    if (this.ceil) this.ceil.visible = this.st.camera.position.y < H - 0.7;
    for (const a of this.arm) a.update(dt);
    for (const c of this.cradle) c.update(dt);
    for (const r of this.ropes) r.step(dt);
    for (const v of this.vats) v.update(dt);
    for (const h of this.hazes) h.uniforms.uT.value = this.t;
    for (const l of this.lamps) if (l.f) l.l.intensity = l.base * (1 - l.f + l.f * (0.6 + 0.4 * Math.sin(this.t * 13 + l.base) * Math.sin(this.t * 5.3)));
  }
}
