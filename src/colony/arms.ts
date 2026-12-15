// The pod's arms: industrial manipulators bolted to the hardpoints on the equipment band. Each is a yawing turret, a
// shoulder and an elbow driven by hydraulic rams, a wrist and a tool head (claw, gravity grabber, drill, welder,
// gravity projector), solved by two-bone IK toward a work point and eased like heavy servos. An arm only works inside
// its reach. The cannon is a turret on the same mounts (it aims in the cinematic barrel view, colony/cannon.ts).
import * as THREE from 'three';
import { Kit, std, glow, TAU, hazMat } from './kit';
import { matMaterial } from '../gfx/mat';
import { rigidSkin } from '../gfx/rigidSkin';
import { dressArm, dressHead } from './unit07Glb';
import { armSheet, machSheet, hazardTex, COL } from './tex';
import { POD_R, BAND_Y, type Hardpoint } from './podModel';
import type { ClawReach } from '../world/geo/ores';
import type { Colony } from './colony';
import type { Creature } from '../game/creature';
import type { ArmJob } from './salvage';
import { sfx } from '../audio/audio';
import { vfx2d } from '../game/vfx2d';
import { floatText } from '../ui/floatText';
import { clamp, damp } from '../core/rand';

export type ArmKind = 'manipulator' | 'grabber' | 'drill' | 'welder' | 'cannon' | 'gravity';
export interface ArmDef { name: string; short: string; l1: number; l2: number; paint: string; desc: string; idleKW: number; workKW: number; hp: number }
export const ARM_DEF: Record<ArmKind, ArmDef> = {
  manipulator: { name: 'Manipulator Arm', short: 'MANIP', l1: 2.7, l2: 2.5, paint: COL.orange, desc: 'Three-finger claw on a six-metre boom. Scans, samples and plants seeds at its tip.', idleKW: 1.5, workKW: 5, hp: 260 },
  grabber: { name: 'Gravity Grabber', short: 'GRAB', l1: 2.9, l2: 2.8, paint: '#b3542c', desc: 'A graviton coil at the end of a long boom: lifts a creature or a boulder, swings it, throws it.', idleKW: 2, workKW: 14, hp: 300 },
  drill: { name: 'Core Drill Arm', short: 'DRILL', l1: 2.5, l2: 2.3, paint: '#c79a2a', desc: 'A heavy boom with a fluted core bit. Bores seams and rock in reach into ore.', idleKW: 2, workKW: 18, hp: 360 },
  welder: { name: 'Welder Arm', short: 'WELD', l1: 2.7, l2: 2.6, paint: '#5d7a8a', desc: 'An arc torch and wire feed. Repairs the pod, structures, drones and arms in reach.', idleKW: 1.5, workKW: 12, hp: 260 },
  cannon: { name: 'Mass Driver Cannon', short: 'CANNON', l1: 0.7, l2: 3.4, paint: '#59604a', desc: 'A coil-gun turret on the band. Aimed from over the barrel. Long range, slow to recharge.', idleKW: 2, workKW: 40, hp: 420 },
  gravity: { name: 'Gravity Projector', short: 'G-PROJ', l1: 1.9, l2: 1.6, paint: '#4b4f78', desc: 'A field lens on a short boom that throws a lift field fourteen metres out.', idleKW: 3, workKW: 22, hp: 280 },
};
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _r = new THREE.Vector3(), _w = new THREE.Vector3();
/** the grabber's and the projector's wrist over their work (they look along the boom at it) */
const WORK_LIFT = 0.3;
/** the claw, the drill and the torch point down at their work, this far below the horizontal; the IK puts their
 *  WORKING POINT (the claw's fingertips, the bit's point, the nozzle: tip()) on the target, the wrist joint backed up
 *  the tool from it */
const TOOL_ANG = -Math.PI / 2 + 0.15;
/** where the claw's fingertips are when they touch the ground at a spot (m over it): what inReach tests */
export const TOUCH_Y = 0.04;
/** how far each tool's working point sits past the wrist joint along the tool: the head's 0.22 m and tip()'s offset */
const TOOL_LEN: Record<ArmKind, number> = { manipulator: 0.84, grabber: 0.82, drill: 1.57, welder: 1.17, cannon: 0, gravity: 0.82 };
const pointsDown = (k: ArmKind) => k === 'manipulator' || k === 'drill' || k === 'welder';
/** the claw's and the torch's wrist turns only this far either way (update() clamps it) */
const WRIST_STOP = 1.6;
/** the turret's yaw stop either side of its hardpoint (update() clamps to the same) */
const YAW_STOP = 1.75;
/** the shoulder pivot on the turret: up and out from the hardpoint flange */
const SHOULDER_Y = 0.42, SHOULDER_Z = 0.3;
/** the landed manipulator's geometry for placing the starter seam (world/geo/ores.ts starterSeam): the claw on
 *  hardpoint 01 at level 1, its fingertips TOUCH_Y over the ground (the wrist backed up the claw from them) */
export function clawReach(): ClawReach {
  const d = ARM_DEF.manipulator, L = TOOL_LEN.manipulator;
  return { hpR: POD_R + 0.16, hpY: BAND_Y, sy: SHOULDER_Y, sz: SHOULDER_Z, boom: d.l1 + d.l2, yawStop: YAW_STOP, toolH: Math.cos(TOOL_ANG) * L, toolV: -Math.sin(TOOL_ANG) * L, touchY: TOUCH_Y };
}
const UP = new THREE.Vector3(0, 1, 0);

/** a hydraulic ram between two objects: a barrel on A, a chrome rod on B, re-aimed every frame */
class Ram {
  readonly barrel: THREE.Mesh; readonly rod: THREE.Mesh;
  constructor(parent: THREE.Object3D, readonly a: THREE.Object3D, readonly aOff: THREE.Vector3, readonly b: THREE.Object3D, readonly bOff: THREE.Vector3, r: number, mBarrel: THREE.Material, mRod: THREE.Material) {
    this.barrel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10).translate(0, 0.5, 0), mBarrel);
    this.rod = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 1, 8).translate(0, 0.5, 0), mRod);
    for (const m of [this.barrel, this.rod]) { m.castShadow = true; parent.add(m); }
    this.parent = parent;
  }
  private parent: THREE.Object3D;
  update() {
    const A = this.a.localToWorld(_v.copy(this.aOff)), B = this.b.localToWorld(_v2.copy(this.bOff));
    this.parent.worldToLocal(A); this.parent.worldToLocal(B);
    const d = B.clone().sub(A), L = d.length(); d.normalize();
    _q.setFromUnitVectors(UP, d);
    this.barrel.position.copy(A); this.barrel.quaternion.copy(_q); this.barrel.scale.set(1, L * 0.6, 1);
    this.rod.position.copy(B); this.rod.quaternion.setFromUnitVectors(UP, d.negate()); this.rod.scale.set(1, L * 0.5, 1);
  }
}

export class Arm {
  readonly def: ArmDef;
  readonly root = new THREE.Group();
  readonly turret = new THREE.Group(); readonly shoulder = new THREE.Group(); readonly elbow = new THREE.Group(); readonly wrist = new THREE.Group(); readonly head = new THREE.Group();
  readonly fingers: THREE.Group[] = [];
  private bit: THREE.Group | null = null;
  private rams: Ram[] = [];
  hp: number; maxHp: number;
  /** where the tip is going (world); null: the parked pose */
  target: THREE.Vector3 | null = null;
  /** under direct control */
  controlled = false;
  /** working now (drill spinning, torch lit, field on) */
  working = false;
  /** what the grabber or the projector holds */
  holding: Creature | null = null;
  heat = 0;
  /** slot level bonus (tools.ts sets it from the wheel slot running this arm) */
  level = 1;
  /** work it does on its own (salvage.ts): strip a wreck piece, or work a spot with the claw */
  job: ArmJob | null = null;
  /** claw seconds toward the next ore, stone or log (salvage.ts HAND_MINE_S) */
  clawAcc = 0;
  private yaw = 0; private a1 = 1.2; private a2 = -2.3; private aw = 0;
  private sy = SHOULDER_Y; private sz = SHOULDER_Z;
  private t = Math.random() * 10; private sfxT = 0; private grip = 0;
  readonly id: number;
  private static seq = 0;
  constructor(readonly colony: Colony, readonly kind: ArmKind, readonly hpt: Hardpoint) {
    this.def = ARM_DEF[kind];
    this.id = ++Arm.seq;
    this.maxHp = this.hp = this.def.hp;
    this.build();
    hpt.mount.add(this.root);
    hpt.cap.visible = false;
    this.root.userData.arm = this;
  }
  get name() { return `${this.def.short} ${String(this.hpt.i + 1).padStart(2, '0')}`; }
  /** the reach from the pod's centre on the ground (m), with the slot's level */
  get reach() {
    if (this.kind === 'cannon') return 70 * (1 + (this.level - 1) * 0.15);
    if (this.kind === 'gravity') return 14 * (1 + (this.level - 1) * 0.12);
    // straight out from the hardpoint over level ground: the same boom the servos solve (canTouch). A claw, bit or
    // torch touches the ground with its working point, the tool's length past the wrist
    const L = (this.def.l1 + this.def.l2) * (1 + (this.level - 1) * 0.08) - 0.05;
    if (pointsDown(this.kind)) {
      const t = TOOL_LEN[this.kind], drop = this.hpt.y + this.sy - (TOUCH_Y - Math.sin(TOOL_ANG) * t);
      return this.hpt.r + this.sz + Math.sqrt(Math.max(0, L * L - drop * drop)) + Math.cos(TOOL_ANG) * t;
    }
    const drop = this.hpt.y + this.sy - WORK_LIFT;
    return this.hpt.r + this.sz + Math.sqrt(Math.max(0, L * L - drop * drop));
  }
  /** the wrist joint's goal (root frame) for a working point T (root frame): for a tool that points down, backed up
   *  the tool from T in the boom's plane (the turret's axis and T); the others work with the wrist itself */
  private wristFor(T: THREE.Vector3, out: THREE.Vector3) {
    if (!pointsDown(this.kind)) return out.copy(T);
    const h = Math.hypot(T.x, T.z) || 1e-6, t = TOOL_LEN[this.kind], ch = Math.cos(TOOL_ANG) * t, cv = Math.sin(TOOL_ANG) * t;
    return out.set(T.x - (T.x / h) * ch, T.y - cv, T.z - (T.z / h) * ch);
  }
  /** the boom's own reach (IK), for the projector and the grabber's hold distance */
  get boom() { return (this.def.l1 + this.def.l2) * (1 + (this.level - 1) * 0.08); }

  // ------------------------------------------------------------------ the model
  private build() {
    // MODELS v8: every surface from the MATERIAL LIBRARY (hd 2: the arms are seen close): the arm's enamel in its paint
    // colour, dark anodised housings, machined steel, chrome rods, rubber hoses, hazard paint
    const kind = this.kind, d = this.def;
    const paint = matMaterial('enamel_white', { hd: 2, color: parseInt(d.paint.slice(1), 16) });
    const dark = matMaterial('metal_dark', { hd: 2 }), steel = matMaterial('metal_machined', { hd: 2 }), chrome = matMaterial('chrome', { hd: 2, phong: true, shininess: 60, specular: 0x666666 }), rubber = matMaterial('rubber_black', { hd: 2 });
    const hazard = hazMat();
    this.rubber = rubber; this.hazard = hazard;
    void armSheet; void machSheet; void hazardTex; void std;
    this.mats = { paint, dark, steel, chrome };
    const R = this.root;
    // base: a slewing ring on the hardpoint flange, the turret housing with its drive motor
    R.add(this.turret);
    { const k = new Kit();
      k.cyl(0.4, 0.44, 0.16, dark, { p: [0, 0, 0.06], r: [Math.PI / 2, 0, 0] }, 24);
      k.tor(0.41, 0.03, steel, { p: [0, 0, 0.15] }, 6, 28);
      k.boltRing([0, 0, 0.14], [0, 0, 1], 0.34, 10, steel, 0.018);
      R.add(k.build('arm-base')); }
    { const k = new Kit();
      k.cyl(0.36, 0.36, 0.5, paint, { p: [0, 0.15, 0.3] }, 24);
      k.cyl(0.38, 0.38, 0.05, dark, { p: [0, -0.08, 0.3] }, 24);
      k.boltRing([0, -0.05, 0.3], [0, 1, 0], 0.32, 12, steel, 0.016);
      k.rbox(0.5, 0.36, 0.46, paint, { p: [0, 0.36, 0.3] }, 0.04);
      k.cyl(0.13, 0.13, 0.32, dark, { p: [0.33, 0.16, 0.22] }, 16);       // slew motor
      for (let i = 0; i < 5; i++) k.cyl(0.145, 0.145, 0.018, steel, { p: [0.33, 0.04 + i * 0.06, 0.22] }, 16); // cooling fins
      k.cyl(0.07, 0.07, 0.36, steel, { p: [0.33, 0.36, 0.22] }, 10);
      k.rbox(0.12, 0.1, 0.1, dark, { p: [-0.3, 0.3, 0.22] }, 0.015);     // junction box
      k.pipe([[-0.3, 0.25, 0.22], [-0.32, 0.05, 0.12], [-0.2, -0.05, 0.05]], 0.018, dark, 10, 6);
      for (const s of [-1, 1]) { k.rbox(0.08, 0.5, 0.42, paint, { p: [s * 0.22, 0.48, this.sz] }, 0.02); k.boltRing([s * 0.265, this.sy, this.sz], [s, 0, 0], 0.13, 6, steel, 0.014); }   // shoulder clevis cheeks
      k.box(0.46, 0.06, 0.16, hazard, { p: [0, 0.2, 0.56] });
      this.turret.add(k.build('turret')); }
    this.shoulder.position.set(0, this.sy, this.sz); this.turret.add(this.shoulder);
    const L1 = d.l1, L2 = d.l2;
    if (kind === 'cannon') { this.buildCannon(paint, dark, steel, chrome); return; }
    // upper arm: a rounded box boom with side doubler plates, flanged lightening holes, a bolted joint hub, a cable
    // drag chain and two hydraulic hoses with fittings
    { const k = new Kit();
      k.cyl(0.18, 0.18, 0.5, dark, { r: [0, 0, Math.PI / 2] }, 18);
      for (const s of [-1, 1]) { k.cyl(0.11, 0.11, 0.04, dark, { p: [s * 0.27, 0, 0], r: [0, 0, Math.PI / 2] }, 14); k.boltRing([s * 0.25, 0, 0], [s, 0, 0], 0.15, 8, dark, 0.014); }
      k.rbox(0.3, 0.34, L1 - 0.2, paint, { p: [0, 0, L1 / 2] }, 0.045);
      k.rbox(0.32, 0.06, L1 - 0.6, dark, { p: [0, 0.2, L1 / 2] }, 0.02);
      for (const s of [-1, 1]) k.rbox(0.02, 0.24, L1 - 0.7, paint, { p: [s * 0.158, -0.02, L1 / 2] }, 0.008);
      for (let i = 0; i < 3; i++) { const z = 0.5 + (i * (L1 - 1)) / 2; k.cyl(0.07, 0.07, 0.34, dark, { p: [0, -0.02, z], r: [0, 0, Math.PI / 2] }, 14); for (const s of [-1, 1]) k.tor(0.08, 0.012, dark, { p: [s * 0.172, -0.02, z], r: [0, Math.PI / 2, 0] }, 4, 14); }
      for (let i = 0; i < Math.floor((L1 - 0.8) / 0.09); i++) k.box(0.07, 0.05, 0.075, rubber, { p: [-0.12, 0.25, 0.4 + i * 0.09] });
      k.pipe([[0.17, 0.12, 0.1], [0.2, 0.18, L1 * 0.5], [0.17, 0.12, L1 - 0.1]], 0.03, rubber, 12, 6);
      k.pipe([[0.19, 0.06, 0.12], [0.23, 0.08, L1 * 0.5], [0.19, 0.05, L1 - 0.12]], 0.022, rubber, 12, 6);
      for (const z of [0.12, L1 - 0.12]) k.cyl(0.035, 0.035, 0.05, dark, { p: [0.18, 0.1, z], r: [Math.PI / 2, 0, 0] }, 6);
      this.shoulder.add(k.build('upper')); }
    this.elbow.position.set(0, 0, L1); this.shoulder.add(this.elbow);
    { const k = new Kit();
      k.cyl(0.16, 0.16, 0.42, dark, { r: [0, 0, Math.PI / 2] }, 18);
      for (const s of [-1, 1]) { k.cyl(0.1, 0.1, 0.04, dark, { p: [s * 0.23, 0, 0], r: [0, 0, Math.PI / 2] }, 14); k.boltRing([s * 0.21, 0, 0], [s, 0, 0], 0.13, 8, dark, 0.013); }
      k.rbox(0.24, 0.26, L2 - 0.25, paint, { p: [0, 0, L2 / 2] }, 0.04);
      k.box(0.26, 0.05, L2 - 0.5, hazard, { p: [0, 0.14, L2 / 2] });
      for (let i = 0; i < 2; i++) { const z = 0.6 + i * (L2 - 1.1); k.cyl(0.055, 0.055, 0.26, dark, { p: [0, 0, z], r: [0, 0, Math.PI / 2] }, 12); }
      k.pipe([[-0.14, 0.08, 0.05], [-0.16, 0.12, L2 * 0.5], [-0.12, 0.05, L2 - 0.1]], 0.025, rubber, 12, 6);
      k.rbox(0.28, 0.2, 0.18, dark, { p: [0, 0, L2 - 0.12] }, 0.03);   // wrist actuator housing
      k.boltRing([0, 0, L2 - 0.02], [0, 0, 1], 0.08, 6, dark, 0.012);
      this.elbow.add(k.build('fore')); }
    this.wrist.position.set(0, 0, L2); this.elbow.add(this.wrist);
    { const k = new Kit(); k.sph(0.15, dark, {}, 12, 8); k.cyl(0.13, 0.13, 0.2, steel, { p: [0, 0, 0.12], r: [Math.PI / 2, 0, 0] }, 12); this.wrist.add(k.build('wrist')); }
    this.head.position.set(0, 0, 0.22); this.wrist.add(this.head);
    this.buildHead(paint, dark, steel, chrome);
    // the rams: shoulder (turret -> upper boom) and elbow (upper boom -> forearm)
    this.rams.push(new Ram(this.root, this.turret, new THREE.Vector3(0, 0.12, 0.62), this.shoulder, new THREE.Vector3(0, -0.2, L1 * 0.42), 0.075, paint, chrome));
    this.rams.push(new Ram(this.root, this.shoulder, new THREE.Vector3(0, 0.26, L1 * 0.55), this.elbow, new THREE.Vector3(0, 0.2, 0.45), 0.06, paint, chrome));
    // MODELS v8: the ~30 part meshes (each part one mesh per material, drawn again for shadows) as one skinned mesh per
    // material, the parts as its bones: the same arm in ~8 draw calls instead of ~60
    for (const r of this.rams) r.update();
    // the manipulator wears its Blender model (unit07Glb.ts; the code-built looks stay as the fallback)
    if (kind === 'manipulator') dressArm(this, this.rams, () => rigidSkin(R, { name: 'arm', radius: L1 + L2 + 1.5 }));
    else dressHead({ root: R, head: this.head, bit: this.bit }, kind, () => rigidSkin(R, { name: 'arm', radius: L1 + L2 + 1.5 }));   // V9 4.2 scrap-built heads
    rigidSkin(R, { name: 'arm', radius: L1 + L2 + 1.5 });
  }
  private mats!: { paint: THREE.Material; dark: THREE.Material; steel: THREE.Material; chrome: THREE.Material };
  private rubber!: THREE.Material; private hazard!: THREE.Material;
  private buildHead(paint: THREE.Material, dark: THREE.Material, steel: THREE.Material, chrome: THREE.Material) {
    const H = this.head, k = new Kit();
    if (this.kind === 'manipulator') {
      k.cyl(0.2, 0.16, 0.24, paint, { p: [0, 0, 0.12], r: [Math.PI / 2, 0, 0] }, 12);
      k.rbox(0.08, 0.08, 0.04, glow(0x7fd48a, 2), { p: [0.1, 0.12, 0.16] });
      k.boltRing([0, 0, 0.245], [0, 0, 1], 0.15, 6, steel, 0.012);
      H.add(k.build('claw-palm'));
      for (let i = 0; i < 3; i++) {
        const f = new THREE.Group(); f.position.set(Math.sin((i / 3) * TAU) * 0.13, Math.cos((i / 3) * TAU) * 0.13, 0.24); f.rotation.z = -(i / 3) * TAU; H.add(f);
        const fk = new Kit(); fk.rbox(0.07, 0.06, 0.26, steel, { p: [0, 0, 0.13] }); fk.rbox(0.06, 0.05, 0.2, dark, { p: [0, -0.04, 0.32], r: [0.5, 0, 0] }); fk.rbox(0.07, 0.03, 0.06, this.rubber, { p: [0, -0.08, 0.4], r: [0.5, 0, 0] });
        f.add(fk.build('finger')); this.fingers.push(f);
      }
    } else if (this.kind === 'grabber') {
      k.cyl(0.24, 0.2, 0.3, paint, { p: [0, 0, 0.15], r: [Math.PI / 2, 0, 0] }, 14);
      k.tor(0.3, 0.07, dark, { p: [0, 0, 0.36] }, 8, 24);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.rbox(0.06, 0.06, 0.38, steel, { p: [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.52] }); }
      k.sph(0.12, glow(0xa080ff, 2.4), { p: [0, 0, 0.36] }, 10, 8);
      H.add(k.build('grab-head'));
    } else if (this.kind === 'drill') {
      k.cyl(0.26, 0.24, 0.5, paint, { p: [0, 0, 0.2], r: [Math.PI / 2, 0, 0] }, 16);
      for (let i = 0; i < 6; i++) k.rbox(0.04, 0.5, 0.06, dark, { p: [Math.cos(i) * 0.26, Math.sin(i) * 0.26, 0.2], r: [Math.PI / 2, 0, -i] });
      k.boltRing([0, 0, 0.46], [0, 0, 1], 0.2, 8, steel, 0.014);
      k.pipe([[0.2, 0.15, 0.0], [0.3, 0.2, 0.2], [0.22, 0.12, 0.4]], 0.022, this.rubber, 10, 6);
      H.add(k.build('drill-motor'));
      const bk = new Kit();
      bk.cone(0.2, 0.9, steel, { p: [0, 0, 0.9], r: [Math.PI / 2, 0, 0] }, 12);
      for (let i = 0; i < 9; i++) bk.tor(0.18 - i * 0.018, 0.022, chrome, { p: [0, 0, 0.5 + i * 0.09], r: [0, 0, i * 0.7] }, 4, 10, Math.PI * 1.3);
      this.bit = new THREE.Group(); this.bit.add(bk.build('bit')); H.add(this.bit);
    } else if (this.kind === 'welder') {
      k.rbox(0.24, 0.24, 0.34, paint, { p: [0, 0, 0.17] });
      k.cyl(0.07, 0.04, 0.5, chrome, { p: [0, -0.02, 0.55], r: [Math.PI / 2, 0, 0] }, 10);
      k.cyl(0.035, 0.035, 0.1, matMaterial('metal_brushed', { hd: 2, color: 0xe09a6a }), { p: [0, -0.02, 0.84], r: [Math.PI / 2, 0, 0] }, 8);
      k.cyl(0.09, 0.09, 0.42, matMaterial('enamel_white', { hd: 2, color: 0x3a6a9a }), { p: [0.2, 0.06, 0.1], r: [Math.PI / 2, 0, 0] }, 10);
      k.pipe([[0.2, 0.06, 0.32], [0.12, 0.0, 0.45], [0.02, -0.02, 0.4]], 0.018, this.rubber, 8, 4);
      H.add(k.build('weld-head'));
    } else if (this.kind === 'gravity') {
      k.cyl(0.24, 0.2, 0.26, paint, { p: [0, 0, 0.13], r: [Math.PI / 2, 0, 0] }, 14);
      k.lathe([[0.1, 0], [0.42, 0.12], [0.5, 0.2], [0.46, 0.24], [0.1, 0.12]], dark, { p: [0, 0, 0.28], r: [Math.PI / 2, 0, 0] }, 24);
      { const brass = matMaterial('hv_brass', { hd: 4 }); for (let i = 0; i < 3; i++) k.tor(0.2 + i * 0.1, 0.025, brass, { p: [0, 0, 0.36 + i * 0.03] }, 5, 20); }
      k.sph(0.12, glow(0x9a8aff, 2.6), { p: [0, 0, 0.42] }, 10, 8);
      H.add(k.build('proj-head'));
    }
  }
  private barrel: THREE.Group | null = null;
  private recoil = 0;
  private buildCannon(paint: THREE.Material, dark: THREE.Material, steel: THREE.Material, chrome: THREE.Material) {
    // the shoulder is the trunnion; the barrel group pitches on it
    const k = new Kit();
    k.rbox(0.9, 0.6, 1.0, paint, { p: [0, 0.05, 0.2] });
    k.rbox(0.96, 0.12, 0.7, dark, { p: [0, 0.4, 0.15] });
    k.cyl(0.36, 0.36, 0.5, dark, { p: [-0.62, 0.05, 0.1], r: [0, 0, Math.PI / 2] }, 14); // capacitor drum
    for (let i = 0; i < 5; i++) k.tor(0.36, 0.02, steel, { p: [-0.45 - i * 0.08, 0.05, 0.1], r: [0, Math.PI / 2, 0] }, 4, 16);
    k.boltRing([0.46, 0.05, 0.2], [1, 0, 0], 0.2, 8, steel, 0.016); k.boltRing([-0.46, 0.05, 0.2], [-1, 0, 0], 0.2, 8, steel, 0.016);
    this.shoulder.add(k.build('mantlet'));
    const b = new THREE.Group(); this.shoulder.add(b); this.barrel = b;
    const bk = new Kit();
    bk.cyl(0.17, 0.2, 3.2, dark, { p: [0, 0.05, 2.1], r: [Math.PI / 2, 0, 0] }, 14);
    for (let i = 0; i < 10; i++) bk.tor(0.21, 0.03, i % 3 ? steel : chrome, { p: [0, 0.05, 0.8 + i * 0.22] }, 5, 16);
    bk.rbox(0.5, 0.36, 0.5, dark, { p: [0, 0.05, 3.8] });
    for (const s of [-1, 1]) bk.rbox(0.06, 0.3, 0.42, steel, { p: [s * 0.28, 0.05, 3.8] });
    bk.rbox(0.05, 0.05, 2.6, this.rubber, { p: [0.24, 0.24, 1.6] });
    bk.rbox(0.12, 0.16, 0.3, paint, { p: [0, 0.34, 1.0] });
    b.add(bk.build('barrel'));
    this.wrist.position.set(0, 0.05, 4.05); b.add(this.wrist); // the muzzle
  }

  // ------------------------------------------------------------------ the tip
  /** the tool's working point, world */
  tip(out = new THREE.Vector3()) {
    if (this.kind === 'cannon') return this.wrist.getWorldPosition(out);
    const off = this.kind === 'drill' ? 1.35 : this.kind === 'welder' ? 0.95 : this.kind === 'manipulator' ? 0.62 : 0.6;
    return this.head.localToWorld(out.set(0, 0, off));
  }
  /** the shoulder pivot, world */
  pivot(out = new THREE.Vector3()) { return this.shoulder.getWorldPosition(out); }
  /** can the tool's working point (the claw's fingertips, the bit, the nozzle; the grabber's wrist) be put at world
   *  point (x, y, z): the very IK update() solves (the turret's yaw stop, the boom's two lengths with the slot's level,
   *  the shoulder's height and offset on the turret, the wrist turned so the tool points down within its stop) */
  canTouch(x: number, y: number, z: number) {
    if (this.kind === 'cannon' || this.kind === 'gravity') return this.inReach(x, z);
    this.root.updateWorldMatrix(true, false);
    const T = this.root.worldToLocal(_r.set(x, y, z));
    if (Math.abs(Math.atan2(T.x, T.z)) > YAW_STOP) return false;
    const W = this.wristFor(T, _w);
    const k = 1 + (this.level - 1) * 0.08, l1 = this.def.l1 * k, l2 = this.def.l2 * k;
    const dH = Math.hypot(W.x, W.z) - this.sz, dY = W.y - this.sy, D = Math.hypot(dH, dY);
    if (!(dH > 0.2 && D <= l1 + l2 - 0.05 && D >= Math.abs(l1 - l2) + 0.15)) return false;
    if (this.kind === 'manipulator' || this.kind === 'welder') {
      // the wrist must turn the tool down that far (update() clamps it at WRIST_STOP)
      const cS = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), cE = clamp((l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2), -1, 1);
      const a1 = Math.atan2(dY, dH) + Math.acos(cS), a2 = -(Math.PI - Math.acos(cE));
      if (Math.abs(TOOL_ANG - (a1 + a2)) > WRIST_STOP) return false;
    }
    return true;
  }
  /** can the claw (drill, torch) work the ground at (x, z): its working point gets down to TOUCH_Y over the real
   *  ground there, clear of the hull. The cannon and the projector aim over their own side of the pod instead */
  inReach(x: number, z: number) {
    const pod = this.colony.pod, d = Math.hypot(x - pod.x, z - pod.z);
    if (this.kind === 'cannon' || this.kind === 'gravity') {
      if (d > this.reach) return false;
      const a = Math.atan2(x - pod.x, z - pod.z) - (this.hpt.angle + pod.yaw);
      return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 2.2;
    }
    if (d < POD_R + 0.4 || d > this.reach + 2) return false;
    const R = this.colony.g.region, N = R.N - 0.01;
    const gy = this.colony.g.world.surfaceY(clamp(x, 0, N), clamp(z, 0, N));
    return this.canTouch(x, gy + (pointsDown(this.kind) ? TOUCH_Y : WORK_LIFT), z);
  }
  /** the nearest point to (x, z) the tip can reach */
  clampReach(p: THREE.Vector3) {
    const pod = this.colony.pod;
    if (this.kind !== 'cannon' && this.kind !== 'gravity') {
      if (this.inReach(p.x, p.z)) return p;
      // the farthest reachable point on the line from the middle of the arm's own ground (straight out from its
      // hardpoint) toward p: the IK's real envelope, not a circle around the pod
      const a = this.hpt.angle + pod.yaw, mid = (this.hpt.r + this.sz + this.reach) / 2 + 0.6;
      const ax = pod.x + Math.sin(a) * mid, az = pod.z + Math.cos(a) * mid;
      let lo = 0, hi = 1;
      for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (this.inReach(ax + (p.x - ax) * m, az + (p.z - az) * m)) lo = m; else hi = m; }
      p.x = ax + (p.x - ax) * lo; p.z = az + (p.z - az) * lo;
      return p;
    }
    let dx = p.x - pod.x, dz = p.z - pod.z; let d = Math.hypot(dx, dz) || 1;
    let a = Math.atan2(dx, dz) - (this.hpt.angle + pod.yaw); a = Math.atan2(Math.sin(a), Math.cos(a));
    const lim = this.kind === 'cannon' || this.kind === 'gravity' ? 2.2 : 1.7;
    if (Math.abs(a) > lim) { const na = this.hpt.angle + pod.yaw + Math.sign(a) * lim; dx = Math.sin(na) * d; dz = Math.cos(na) * d; }
    const r = clamp(d, 3.0, this.reach); d = Math.hypot(dx, dz) || 1;
    p.x = pod.x + (dx / d) * r; p.z = pod.z + (dz / d) * r;
    return p;
  }

  // ------------------------------------------------------------------ servo update
  update(dt: number, simDt: number) {
    this.t += dt;
    this.root.updateWorldMatrix(true, false);
    const L1 = this.def.l1, L2 = this.def.l2;
    let yawG = 0, a1G = 1.25, a2G = -2.45, awG = 0.9;
    if (this.target) {
      const T = this.root.worldToLocal(_v.copy(this.target));
      yawG = clamp(Math.atan2(T.x, T.z), -YAW_STOP, YAW_STOP);
      // the claw, the bit and the torch put their working point on the target: the wrist goes the tool's length above
      const Wt = this.kind === 'cannon' ? T : this.wristFor(T, _w);
      const dH = Math.hypot(Wt.x, Wt.z) - this.sz, dY = Wt.y - this.sy;
      if (this.kind === 'cannon') { a1G = Math.atan2(dY, Math.max(0.5, dH)); a2G = 0; awG = 0; }
      else {
        let D = Math.hypot(dH, dY); const k = 1 + (this.level - 1) * 0.08, l1 = L1 * k, l2 = L2 * k;
        D = clamp(D, Math.abs(l1 - l2) + 0.1, l1 + l2 - 0.02);
        const phi = Math.atan2(dY, dH);
        const cS = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), cE = clamp((l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2), -1, 1);
        a1G = phi + Math.acos(cS); a2G = -(Math.PI - Math.acos(cE));
        // the tool points down at its work (the projector and the grabber look along the boom at their target)
        const toolAng = this.kind === 'gravity' || this.kind === 'grabber' ? phi - 0.2 : -Math.PI / 2 + 0.15;
        awG = toolAng - (a1G + a2G);
        if (this.kind === 'manipulator' || this.kind === 'welder') awG = clamp(awG, -WRIST_STOP, WRIST_STOP);
      }
    } else {
      // parked: folded up against the hull, swaying a hair
      yawG = Math.sin(this.t * 0.3 + this.hpt.i) * 0.04; a1G = 1.25 + Math.sin(this.t * 0.5) * 0.02; a2G = -2.5; awG = 0.7;
      if (this.kind === 'cannon') { a1G = 0.08; a2G = 0; awG = 0; }
    }
    const sp = this.controlled ? 7 : 3.4;
    this.yaw = damp(this.yaw, yawG, sp, dt); this.a1 = damp(this.a1, a1G, sp, dt); this.a2 = damp(this.a2, a2G, sp * 1.2, dt); this.aw = damp(this.aw, awG, sp * 1.6, dt);
    this.turret.rotation.y = this.yaw;
    if (this.kind === 'cannon') {
      this.shoulder.rotation.x = -this.a1;
      this.recoil = damp(this.recoil, 0, 6, dt);
      if (this.barrel) this.barrel.position.z = -this.recoil * 0.5;
    } else {
      this.shoulder.rotation.x = -this.a1; this.elbow.rotation.x = -this.a2; this.wrist.rotation.x = -this.aw;
    }
    // claws: open when reaching, close when holding / sampling
    const gripG = this.holding ? 1 : this.working ? 0.8 : this.target ? 0.1 : 0.6;
    this.grip = damp(this.grip, gripG, 6, dt);
    for (const f of this.fingers) f.rotation.x = -0.6 + this.grip * 0.9;
    if (this.bit) this.bit.rotation.z += dt * (this.working ? 28 : 0.5);
    if (this.working && this.kind === 'drill') { this.head.position.x = (Math.random() - 0.5) * 0.02; this.head.position.y = (Math.random() - 0.5) * 0.02; }
    else this.head.position.x = this.head.position.y = 0;
    for (const r of this.rams) r.update();
    this.heat = Math.max(0, this.heat - simDt * 0.25);
    // servo whine when moving fast
    this.sfxT -= dt;
    if (this.controlled && this.sfxT <= 0 && Math.abs(yawG - this.yaw) + Math.abs(a1G - this.a1) > 0.25) { this.sfxT = 0.22; sfx('tendril', 2.2, 0.06); }
  }
  /** cannon: the barrel kicks back */
  kick() { this.recoil = 1; }
  /** muzzle direction (world) */
  muzzleDir(out = new THREE.Vector3()) { const q = (this.barrel ?? this.wrist).getWorldQuaternion(new THREE.Quaternion()); return out.set(0, 0, 1).applyQuaternion(q).normalize(); }
  damage(n: number) {
    this.hp = Math.max(0, this.hp - n);
    if (this.hp <= 0) this.colony.alert(`${this.name} knocked out`, 'bad', this.tip());
  }
  repair(n: number) { this.hp = Math.min(this.maxHp, this.hp + n); }
  /** sparks at the tip */
  sparks(n = 4, ramp = 'glowAmber') { const p = this.tip(_v2); vfx2d.play('spark', p.x, p.y, p.z, { scale: 0.3, ramp: ramp as never, emit: n, speed: 2.4, vel: [0, 1.5, 0], grav: 6 }); }
  float(text: string, kind: 'info' | 'good' | 'warn' = 'info') { const p = this.tip(_v2); floatText(this.colony.g, p.x, p.y + 0.6, p.z, text, kind as never, { life: 1.6 }); }
  dispose() { this.root.removeFromParent(); this.hpt.cap.visible = true; }
}
export const ARM_KINDS: ArmKind[] = ['manipulator', 'grabber', 'drill', 'welder', 'cannon', 'gravity'];
void _m;
