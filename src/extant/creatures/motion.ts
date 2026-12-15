// Procedural, physics-flavoured locomotion for the shared skeleton. The game moves the animal (x/z); this turns it
// toward its facing with inertia, sets its height from the ground or the water, and animates a phase-based gait
// chosen by speed: feet are planted on the real ground and held there (no sliding), swing on an arc to a predicted
// landing, and take small corrective steps when it stands or turns. The pelvis bobs and leans with the slope, the
// acceleration and the turn (spring-dampers); the neck looks at what it watches with the head stabilised, the tail
// is a lagging spring chain, the chest breathes (faster after a run), and acts and idles play on a few channels.
// Output: a local rotation per bone, the hips' place and bone scales (model space); body.ts poses the bones.
import * as THREE from 'three';
import type { DriveState } from '../body';
import { Rig, NB, BI, PARENT, UP, aim, ik2, spr, S, clamp, sstep, wrapPi } from './rig';
import { ACTS, chan, zero, type ActName, type ActDef, type Chan } from './acts';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3(), _sd = new THREE.Vector3(), _md = new THREE.Vector3(), _td = new THREE.Vector3();
const _K = new THREE.Vector3(), _T = new THREE.Vector3(), _Tr = new THREE.Vector3(), _s1 = new THREE.Vector3(), _pole = new THREE.Vector3(), _A = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const frac = (x: number) => x - Math.floor(x);
const smoother = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);
const eq = (q: THREE.Quaternion, x: number, y: number, z: number) => q.setFromEuler(_e.set(x, y, z, 'YXZ'));

interface LegS { planted: boolean; lock: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; t: number; d: number; lift: number; fy: number; fy0: number; gy: number; ball: THREE.Vector3 }
interface Run { name: ActName; def: ActDef; t: number; d: number; k: number; res: (() => void) | null; idle: boolean }

export class Motion {
  // ---- the pose (model space)
  readonly lq = Array.from({ length: NB }, () => new THREE.Quaternion());
  readonly hip = new THREE.Vector3();
  readonly ls = new Float32Array(NB).fill(1);
  readonly gq = Array.from({ length: NB }, () => new THREE.Quaternion());
  readonly gp = Array.from({ length: NB }, () => new THREE.Vector3());
  readonly gs = new Float32Array(NB).fill(1);
  /** breathing (chest scale), display morph, flush, glow, wetness */
  breathK = 0; quill = 0; flush = 0; glow = 0; wet = 0;
  // ---- age and size (body.ts sets them)
  headK = 1; eyeK = 1; legK = 1; tailK = 1; elder = 0; young = 0;
  dead = false;
  /** folded wing-arms (the forelimb donor's record says so): they lift and fan open in acts instead of reaching */
  wing = false;
  readonly toModel = new THREE.Matrix4();
  // ---- state
  private yaw = NaN; private yawV = 0; private phase = 0; private vfP = 0; private af = 0; private clock = Math.random() * 100; private tB = Math.random() * 10;
  private legs: LegS[];
  private pitchS = S(); private rollS = S(); private lookY = S(); private lookP = S(); private down = S(); private sleepy = S(); private swim = S(); private exert = S();
  private sneak = S(); private eyeY = S(); private eyeP = S();
  private tailY = Array.from({ length: 8 }, () => S()); private tailP = Array.from({ length: 8 }, () => S());
  private downT = 0; private sleepT = 0; private stepIdle = 0; private still = 0; private nextIdle = 5 + Math.random() * 6;
  private cur: Run | null = null;
  private ch = chan();
  private first = true;
  speed = 0;
  constructor(readonly rig: Rig, readonly root: THREE.Object3D, readonly inner: THREE.Object3D) {
    this.legs = rig.legs.map(() => ({ planted: true, lock: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, d: 0.3, lift: 0, fy: 0, fy0: 0, gy: 0, ball: new THREE.Vector3() }));
    for (let b = 0; b < NB; b++) this.gp[b].copy(rig.rest[b]);
    this.hip.copy(rig.rest[BI.hips]);
  }
  /** the world size of the animal (m, nose to tail) */
  get worldLen() { return this.rig.length * this.inner.scale.x; }
  /** acts and idles run slower on a big body */
  get slow() { return Math.pow(Math.max(0.3, this.worldLen) / 2.6, 0.33) * (1 + 0.12 * this.elder); }

  // ------------------------------------------------------------------------------------------------ acts
  act(name: ActName, k = 1, idle = false): Promise<void> {
    if (this.dead) return Promise.resolve();
    const def = ACTS[name];
    this.end(true);
    if (name === 'lie' || name === 'sleep') { this.downT = 1; this.sleepT = name === 'sleep' ? 1 : 0; }
    else if (name !== 'gulp' && name !== 'sniff' && name !== 'call' && !idle) { this.downT = 0; this.sleepT = 0; }
    return new Promise((res) => { this.cur = { name, def, t: 0, d: def.d * this.slow * (name === 'lie' || name === 'sleep' ? 1 : 1 / (0.8 + 0.2 * clamp(k, 0.5, 1.5))), k: clamp(k, 0.2, 2), res, idle }; });
  }
  private end(early: boolean) {
    const c = this.cur; if (!c) return;
    this.cur = null;
    if (c.res) { const r = c.res; c.res = null; r(); }
    void early;
  }
  /** a hit with no physics to show it: the body kicked by springs */
  kick(dirModel: THREE.Vector3, k: number) {
    this.pitchS.v += -dirModel.z * 3 * k; this.rollS.v += dirModel.x * 3 * k; this.lookY.v += dirModel.x * 4 * k; this.lookP.v += -2 * k;
    for (let i = 0; i < 8; i++) this.tailY[i].v += dirModel.x * (2 + i) * k;
    if (!this.cur || this.cur.idle) void this.act('alarm', 1, true);
  }
  kill() { this.dead = true; this.end(true); }

  // ------------------------------------------------------------------------------------------------ the frame
  update(dt: number, s: DriveState) {
    dt = clamp(dt, 0, 0.12);
    const rig = this.rig, root = this.root, inner = this.inner, sc = inner.scale.x;
    this.clock += dt;
    // ---- heading: a spring with a turn-rate limit (big animals turn slower)
    if (isNaN(this.yaw)) this.yaw = root.rotation.y;
    const n = Math.max(1, Math.ceil(dt * 60)), h = dt / n, Lw = Math.max(0.3, rig.length * sc);
    if (!this.dead) {
      const wY = 7 / Math.pow(Lw / 3, 0.35), maxT = 5.5 / Math.pow(Lw / 3, 0.4);
      for (let i = 0; i < n; i++) { const e = wrapPi(s.face - this.yaw); this.yawV = clamp(this.yawV + (wY * wY * e - 2 * wY * this.yawV) * h, -maxT, maxT); this.yaw += this.yawV * h; }
      this.yaw = wrapPi(this.yaw);
    } else this.yawV = 0;
    root.rotation.y = this.yaw;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const vx = this.dead ? 0 : s.vel.x, vz = this.dead ? 0 : s.vel.z, sp = Math.hypot(vx, vz);
    this.speed = sp;
    const vf = vx * sy + vz * cy;
    this.af += ((vf - this.vfP) / Math.max(dt, 1e-3) - this.af) * Math.min(1, dt * 5); this.vfP = vf;
    // ---- height: the ground, or floating in deep water
    const x = root.position.x, z = root.position.z, gy = s.ground(x, z), wy = s.water ? s.water(x, z) : -Infinity;
    const hipW = rig.hipH * sc * this.legK, depth = wy - gy;
    const swimming = !this.dead && (s.gait === 'swim' || depth > hipW * 0.9);
    spr(this.swim, swimming ? 1 : 0, 4, dt);
    const yT = swimming ? Math.max(gy, wy - hipW * 1.02) : gy;
    root.position.y = this.first ? yT : root.position.y + (yT - root.position.y) * (1 - Math.exp(-dt * 16));
    if (depth > hipW * 0.2 || swimming) this.wet = 1; else this.wet = Math.max(0, this.wet - dt / 40);
    root.updateMatrix(); root.updateWorldMatrix(true, false); inner.updateMatrix(); inner.updateWorldMatrix(false, false);
    this.toModel.copy(inner.matrixWorld).invert();
    // ---- acts and idles
    const c = zero(this.ch);
    this.still = sp < 0.15 ? this.still + dt : 0;
    if (this.cur) {
      const r = this.cur; r.t += dt;
      const u = Math.min(1, r.t / r.d);
      r.def.f(u, c, r.k, this.clock);
      if (u >= r.def.key && r.res) { const f = r.res; r.res = null; f(); }
      if (u >= 1) this.end(false);
    } else if (!this.dead && this.still > this.nextIdle && this.down.x < 0.2 && !swimming) {
      const pick: ActName[] = ['look', 'sniff', 'yawn', 'shake', 'look', rig.fam === 'theropod' ? 'scratch' : 'sniff'];
      void this.act(pick[Math.floor(Math.random() * pick.length)], 0.8 + Math.random() * 0.4, true);
      this.still = 0; this.nextIdle = 6 + Math.random() * 10;
    }
    if (sp > 0.35 && this.downT > 0) { this.downT = 0; this.sleepT = 0; }
    spr(this.down, this.dead ? 1 : this.downT, 3.2, dt); spr(this.sleepy, this.sleepT, 2, dt);
    spr(this.sneak, s.gait === 'sneak' ? 1 : 0, 4, dt);
    const down = clamp(this.down.x, 0, 1.05), sleepy = clamp(this.sleepy.x, 0, 1);
    // ---- the gait
    const legW = rig.legLen * sc * this.legK, vh = sp / Math.sqrt(9.81 * Math.max(0.05, legW));
    const quad = rig.fam !== 'theropod', sprawl = rig.fam === 'sprawler';
    const moving = !this.dead && sp > 0.08 * Math.sqrt(legW) && down < 0.35;
    const runK = sstep(0.55, 1.15, vh);
    let beta: number, offs: number[];
    if (!quad) { beta = 0.62 - 0.3 * runK; offs = [0, 0.5]; }
    else if (vh < 0.6 || sprawl) { beta = sprawl ? 0.55 - 0.15 * runK : 0.68; offs = sprawl ? [0, 0.5, 0.5, 0] : [0, 0.5, 0.25, 0.75]; }
    else if (vh < 1.2) { beta = 0.5; offs = [0, 0.5, 0.5, 0]; }
    else { beta = 0.36; offs = [0, 0.12, 0.45, 0.57]; }
    const stride = legW * Math.max(0.5, 2.3 * Math.pow(vh, 0.6)) * (1 - 0.3 * this.sneak.x);
    const fr = sp / stride;
    if (moving) this.phase = frac(this.phase + dt * fr);
    spr(this.exert, runK, runK > this.exert.x ? 0.8 : 0.12, dt);
    // ---- the feet: planted (held in the world), swinging on an arc to where they will land, or paddling
    const swimK = this.swim.x;
    let gMin = Infinity, gSum = 0, swinging = 0;
    for (let i = 0; i < rig.legs.length; i++) {
      const L = rig.legs[i], st = this.legs[i];
      // where this foot stands at rest, under the body now (in the world, on the ground)
      _v.set(L.ball.x * (1 + 0.12 * down), 0, L.ball.z - (quad ? 0 : 0.1 * rig.legLen * down)).applyMatrix4(inner.matrixWorld);
      _v.y = s.ground(_v.x, _v.z);
      if (this.first) { st.lock.copy(_v); st.fy = this.yaw; st.planted = true; }
      const psi = frac(this.phase - offs[i]);
      if (moving && st.planted && psi >= beta && psi < beta + 0.5 * (1 - beta) && swimK < 0.5) {
        st.planted = false; st.t = 0; st.d = clamp((1 - beta) / Math.max(fr, 0.05), 0.1, 1.4); st.from.copy(st.lock); st.fy0 = st.fy;
        st.lift = legW * (0.07 + 0.12 * runK) * (1 - 0.4 * this.sneak.x);
      }
      if (!st.planted) {
        st.t += dt;
        const u = clamp(st.t / st.d, 0, 1);
        const lead = Math.max(0, st.d - st.t) + (moving ? (beta / Math.max(fr, 0.05)) * 0.5 : 0);
        st.to.set(_v.x + vx * lead, 0, _v.z + vz * lead);
        _w.copy(st.to).sub(_v); const ml = legW * 0.75; if (_w.length() > ml) st.to.copy(_v).addScaledVector(_w.normalize(), ml);
        st.to.y = s.ground(st.to.x, st.to.z);
        const k = smoother(u);
        st.ball.lerpVectors(st.from, st.to, k);
        st.ball.y = st.from.y + (st.to.y - st.from.y) * k + st.lift * Math.pow(Math.sin(Math.PI * u), 0.8);
        st.fy = st.fy0 + wrapPi(this.yaw - st.fy0) * k;
        if (u >= 1) { st.planted = true; st.lock.copy(st.to); }
        swinging++;
      }
      if (st.planted) { st.ball.copy(st.lock); }
      st.gy = st.ball.y;
      st.ball.y += L.pad * sc * this.legK;
      if (swimK > 0.01) {
        // paddling: a stroke circle under the body
        const a = (this.clock * (1.4 / Math.sqrt(Math.max(0.2, legW))) + offs[i]) * Math.PI * 2;
        _w.set(L.ball.x, L.ball.y + rig.legLen * (0.35 + 0.18 * Math.sin(a)), L.ball.z + rig.legLen * 0.3 * Math.cos(a)).applyMatrix4(inner.matrixWorld);
        st.ball.lerp(_w, swimK);
        if (swimK > 0.5) { st.planted = true; st.lock.set(st.ball.x, s.ground(st.ball.x, st.ball.z), st.ball.z); st.fy = this.yaw; }
      }
      _w.set(0, st.gy, 0); const gyM = (st.gy - root.position.y) / sc;
      gMin = Math.min(gMin, gyM); gSum += gyM;
    }
    // standing: the foot farthest from where it should be takes a small step (one at a time)
    if (!moving && !this.dead && swinging === 0 && down < 0.3 && swimK < 0.5) {
      this.stepIdle += dt;
      if (this.stepIdle > 0.12) {
        let worst = -1, we = legW * 0.14;
        for (let i = 0; i < rig.legs.length; i++) {
          const L = rig.legs[i], st = this.legs[i];
          _v.set(L.ball.x, 0, L.ball.z).applyMatrix4(inner.matrixWorld);
          const e = Math.hypot(st.lock.x - _v.x, st.lock.z - _v.z) + Math.abs(wrapPi(this.yaw - st.fy)) * legW * 0.35;
          if (e > we) { we = e; worst = i; }
        }
        if (worst >= 0) {
          const L = rig.legs[worst], st = this.legs[worst];
          _v.set(L.ball.x, 0, L.ball.z).applyMatrix4(inner.matrixWorld);
          st.planted = false; st.t = 0; st.d = 0.22 * Math.pow(Math.max(0.2, legW), 0.5) * this.slow; st.from.copy(st.lock); st.fy0 = st.fy;
          st.lift = legW * 0.08; this.stepIdle = 0;
        }
      }
    } else this.stepIdle = 0;
    // ---- the trunk: bob, lean into the slope, the acceleration and the turn
    const Lh = 0.3 * Lw;
    const gF = s.ground(x + sy * Lh, z + cy * Lh), gB = s.ground(x - sy * Lh, z - cy * Lh), slope = Math.atan2(gF - gB, 2 * Lh);
    const mv = moving ? Math.min(1, vh * 2.5) : 0;
    const pitchT = -slope * (quad ? 0.85 : 0.5) * (1 - swimK) + clamp(this.af, -6, 6) * 0.025 + 0.08 * runK * (quad ? 0.2 : 1) + c.pitch + 0.05 * this.sneak.x;
    const rollT = clamp(-0.05 * vf * this.yawV, -0.25, 0.25) + c.roll;
    const pitch = spr(this.pitchS, pitchT, 6, dt), roll = spr(this.rollS, rollT, 6, dt);
    const beats = quad && vh < 0.6 && !sprawl ? 4 : 2;
    const bob = mv * legW * (0.022 * (1 - runK) - 0.035 * runK) * Math.cos(Math.PI * 2 * beats * (this.phase - beta / 2)) / sc;
    const pOsc = mv * 0.025 * Math.sin(Math.PI * 2 * beats * this.phase) * (quad ? 0.5 : 1);
    const rOsc = !quad ? mv * 0.035 * (1 - runK) * Math.sin(Math.PI * 2 * (this.phase - beta / 2)) : 0;
    const twist = !quad ? mv * 0.05 * Math.sin(Math.PI * 2 * this.phase) : 0;
    const nL = rig.legs.length, dyG = clamp(0.5 * (gMin + gSum / nL), -0.45 * rig.hipH, 0.3 * rig.hipH);
    const crouch = clamp(c.crouch + 0.1 * this.sneak.x + 0.04 * runK + 0.03 * this.elder, 0, 0.5);
    const Rh = rig.rest[BI.hips], standY = Rh.y * this.legK * (1 - crouch) + bob + dyG * (1 - swimK);
    const lieY = rig.rad[BI.hips] * 1.05 + gMin * 0.5;
    this.hip.set(Rh.x, standY + (lieY - standY) * clamp(down, 0, 1), Rh.z + (quad ? 0 : -0.04 * rig.legLen * down));
    if (this.dead && !quad) this.hip.y = lieY;
    const sh = c.shake * Math.sin(this.clock * 40) * 0.05;
    eq(this.lq[BI.hips], pitch + pOsc - (quad ? 0 : 0.05) * down, twist + sh * 0.3, roll + rOsc + sh + (this.dead ? 1.35 : 0));
    this.lq[BI.root].identity();
    // spine: bend into turns, undulate (sprawlers), breathe
    const bend = clamp(this.yawV * 0.05, -0.12, 0.12), und = sprawl ? 0.16 * mv * Math.sin(Math.PI * 2 * this.phase) : quad ? 0.03 * mv * Math.sin(Math.PI * 2 * this.phase) : 0;
    eq(this.lq[BI.spine1], -0.25 * pitch * (quad ? 0 : 1), bend * 0.3 - und, 0);
    eq(this.lq[BI.spine2], -0.15 * pitch * (quad ? 0 : 1), bend * 0.3 + und * 0.5, 0);
    eq(this.lq[BI.chest], 0, bend * 0.4 + und, -sh * 0.5);
    for (let b = 0; b <= BI.chest; b++) this.fk1(b);
    // ---- legs: planted feet by IK
    if (this.dead) {
      // limp: the legs at their rest angles, a little flexed (the ragdoll's soft target)
      for (const L of rig.legs) { eq(this.lq[L.b[0]], L.front ? 0.3 : -0.35, 0, 0); eq(this.lq[L.b[1]], L.front ? -0.4 : 0.5, 0, 0); eq(this.lq[L.b[2]], -0.3, 0, 0); eq(this.lq[L.b[3]], 0.4, 0, 0); }
    } else for (let i = 0; i < rig.legs.length; i++) this.leg(i, moving ? frac(this.phase - offs[i]) : 0, beta, down, sc);
    // ---- neck and head: look at what it watches, the head held steady against the bob
    let yawT = 0, pitchLT = 0;
    if (s.lookAt && !this.dead) {
      _v.copy(s.lookAt).applyMatrix4(this.toModel).sub(this.gp[BI.head]);
      _qi.copy(this.gq[BI.chest]).invert(); _v.applyQuaternion(_qi);
      yawT = clamp(Math.atan2(_v.x, _v.z), -1.1, 1.1);
      pitchLT = clamp(Math.atan2(-_v.y, Math.hypot(_v.x, _v.z)), -0.5, 0.6) * (Math.abs(yawT) < 1.05 ? 1 : 0.3);
    }
    const ly = spr(this.lookY, yawT, 6, dt), lp = spr(this.lookP, pitchLT, 6, dt);
    const neckP = 0.5 * lp + c.neckP + 0.5 * down + 0.3 * sleepy + 0.1 * this.elder - (pitch + pOsc) * 0.75 - 0.25 * swimK + (this.dead ? 0.4 : 0);
    const neckY = 0.8 * ly + c.neckY + 0.9 * sleepy * rig.sideL + (this.dead ? 0.5 : 0);
    const WP = [0.26, 0.2, 0.16, 0.14, 0.12], WY = [0.12, 0.17, 0.21, 0.22, 0.13];
    for (let i = 0; i < 5; i++) eq(this.lq[BI.neck[i]], WP[i] * neckP, WY[i] * neckY, 0);
    eq(this.lq[BI.head], 0.12 * neckP * 0.5 + 0.35 * lp + c.headP - 0.25 * down + 0.15 * sleepy - 0.1 * swimK, 0.2 * ly + c.headY, c.headR);
    // tail: a chain lagging behind the turn, swaying with the stride
    let wy0 = this.yaw + twist;
    const tw = 13 / Math.sqrt(Math.max(0.5, Lw / 3));
    for (let i = 0; i < 8; i++) {
      const sway = mv * (quad ? 0.04 : 0.07) * Math.sin(Math.PI * 2 * this.phase + Math.PI / 2 - i * 0.4) + (sprawl ? 0.1 * mv * Math.sin(Math.PI * 2 * this.phase - i * 0.6) : 0)
        + swimK * 0.22 * Math.sin(this.clock * 4 - i * 0.7) * (i + 1) / 8;
      const ty = wy0 + sway + (c.tailY + 0.5 * sleepy * rig.sideL) * (i + 1) / 8;
      const st = this.tailY[i];
      if (this.first) st.x = ty;
      st.x = wy0 + wrapPi(st.x - wy0);
      spr(st, ty, tw * (1 - 0.05 * i), dt);
      const loc = clamp(wrapPi(st.x - wy0), -0.55, 0.55);
      wy0 += loc;
      const pt = (c.tailP + 0.18 * down + 0.04 * this.elder - 0.03 * runK) * (0.6 + 0.1 * i) + (this.dead ? 0.08 : 0);
      spr(this.tailP[i], pt, tw * 0.8, dt);
      eq(this.lq[BI.tail[i]], this.tailP[i].x, loc, 0);
    }
    // arms (bipeds): swing a little against the legs, reach in acts
    if (!quad) for (let sd = 0; sd < 2; sd++) {
      const sw = mv * 0.14 * Math.sin(Math.PI * 2 * (this.phase + 0.5 * sd)) * (1 - runK * 0.6);
      if (this.wing) {
        // raise the folded wing and fan the wing finger out and back, stretching the membrane
        const sg = sd === 0 ? rig.sideL : -rig.sideL, f = c.arm + 0.12 * runK;
        eq(this.lq[BI.uarm[sd]], 0.3 * sw + 0.45 * f - 0.1 * down, 0, 0);
        eq(this.lq[BI.farm[sd]], -0.25 * f, 0, 0);
        eq(this.lq[BI.hand[sd]], 0, 0, 0);
        eq(this.lq[BI.finger[sd]], 0, -sg * 0.8 * f, 0);
        continue;
      }
      eq(this.lq[BI.uarm[sd]], sw - 0.7 * c.arm + 0.25 * runK + 0.3 * down, 0, 0);
      eq(this.lq[BI.farm[sd]], -0.25 * runK - 0.6 * c.arm - 0.4 * down, 0, 0);
      eq(this.lq[BI.hand[sd]], 0.2 * c.arm, 0, 0);
      eq(this.lq[BI.finger[sd]], 0.3 + 0.25 * Math.sin(this.clock * 1.3 + sd), 0, 0);
    }
    // jaw, eyes, sac, crest
    const pant = this.exert.x > 0.35 ? (this.exert.x - 0.35) * 0.25 * (0.6 + 0.4 * Math.sin(this.tB * Math.PI * 2)) : 0;
    eq(this.lq[BI.jaw], Math.max(c.jaw, pant, this.dead ? 0.3 : 0) * 0.75, 0, 0);
    const eyT = this.dead || sleepy > 0.5 ? 0 : clamp(ly * 0.4 + 0.15 * Math.sin(this.clock * 0.7), -0.35, 0.35);
    const ey = spr(this.eyeY, eyT, 18, dt), ep = spr(this.eyeP, clamp(lp * 0.3, -0.2, 0.2), 18, dt);
    eq(this.lq[BI.eyeL], ep, ey, 0); eq(this.lq[BI.eyeR], ep, ey, 0);
    this.ls[BI.sac] = 1 + 0.9 * c.sac;
    eq(this.lq[BI.crest], -0.15 * c.flush, 0, 0);
    // breathing: slow at rest, fast after a run, none when dead
    this.tB += dt * (this.dead ? 0 : (0.3 / Math.pow(Lw / 3, 0.25)) * (1 + 2.2 * this.exert.x) * (sleepy > 0.5 ? 0.7 : 1));
    this.breathK = this.dead ? 0 : (0.012 + 0.022 * this.exert.x) * Math.sin(this.tB * Math.PI * 2);
    this.quill += (Math.max(c.quill, 0.1 * this.exert.x) - this.quill) * Math.min(1, dt * 8);
    this.flush += (c.flush - this.flush) * Math.min(1, dt * 5);
    this.glow += (c.glow - this.glow) * Math.min(1, dt * 6);
    // age: the young big-headed, the old a little hunched
    this.ls[BI.head] = this.headK; this.ls[BI.eyeL] = this.ls[BI.eyeR] = this.eyeK;
    this.ls[BI.thigh[0]] = this.ls[BI.thigh[1]] = this.legK;
    if (quad) this.ls[BI.uarm[0]] = this.ls[BI.uarm[1]] = this.legK;
    this.ls[BI.tail[0]] = this.tailK;
    this.fkAll();
    this.first = false;
  }

  // ------------------------------------------------------------------------------------------------ FK and IK
  private fk1(b: number) {
    const p = PARENT[b];
    if (p < 0) { this.gq[b].copy(this.lq[b]); this.gp[b].copy(this.rig.rest[b]); this.gs[b] = this.ls[b]; return; }
    this.gq[b].multiplyQuaternions(this.gq[p], this.lq[b]);
    if (b === BI.hips) this.gp[b].copy(this.hip);
    else this.gp[b].copy(this.rig.off[b]).multiplyScalar(this.gs[p]).applyQuaternion(this.gq[p]).add(this.gp[p]);
    this.gs[b] = this.gs[p] * this.ls[b];
  }
  fkAll() { for (let b = 0; b < NB; b++) this.fk1(b); }

  /** one leg: the ball of the foot on its target, the foot segment at its pitch (heel up late in the stance,
   *  folded in the swing), the toes flat; two-bone IK for the upper and lower segments */
  private leg(i: number, psi: number, beta: number, down: number, sc: number) {
    const L = this.rig.legs[i], st = this.legs[i], [b0, b1, b2, b3] = L.b, P = PARENT[b0];
    // the leg's root joint (hip or shoulder) from the trunk
    this.gs[b0] = this.gs[P] * this.ls[b0];
    _A.copy(this.rig.off[b0]).multiplyScalar(this.gs[P]).applyQuaternion(this.gq[P]).add(this.gp[P]);
    const g = this.gs[b0];
    const l1 = this.rig.off[b1].length() * g, l2 = this.rig.off[b2].length() * g, l3 = this.rig.off[b3].length() * g;
    // targets into model space
    _T.copy(st.ball).applyMatrix4(this.toModel);
    const fy = st.fy - this.yaw;
    _f.set(Math.sin(fy), 0, Math.cos(fy));
    let mOff = 0, curl = 0;
    if (!st.planted) { const u = clamp(st.t / st.d, 0, 1); mOff = 0.55 * Math.sin(Math.PI * u); curl = 0.6 * Math.sin(Math.PI * u); }
    else if (psi > beta - 0.18 && psi < beta) mOff = 0.3 * sstep(beta - 0.18, beta, psi);
    if (this.dead) { mOff = 0.2; curl = 0.3; }
    mOff -= down * (L.metaPitch + (L.front ? 0 : 0.15));
    const mp = L.metaPitch + mOff;
    _md.copy(_f).multiplyScalar(Math.cos(mp)).addScaledVector(UP, -Math.sin(mp));
    _v.copy(_T).addScaledVector(_md, -l3);                     // the ankle (wrist) target
    _pole.copy(L.pole0).applyQuaternion(this.gq[P]);
    ik2(_A, _v, l1, l2, _pole, _K, _Tr, _s1);
    aim(L.d[0], L.s0, _w.copy(_K).sub(_A), _s1, _q1);
    aim(L.d[1], L.s0, _w.copy(_Tr).sub(_K), _s1, _q2);
    _md.copy(_T).sub(_Tr); if (_md.lengthSq() < 1e-10) _md.copy(_f);
    aim(L.d[2], L.s0, _md, _s1, _q3);
    const tp = L.toePitch + curl;
    _td.copy(_f).multiplyScalar(Math.cos(tp)).addScaledVector(UP, -Math.sin(tp));
    _sd.copy(_f).cross(UP); if (_sd.dot(_s1) < 0) _sd.negate();
    aim(L.d[3], L.s0, _td, _sd, _q4);
    this.lq[b0].copy(_qi.copy(this.gq[P]).invert().multiply(_q1));
    this.lq[b1].copy(_q.copy(_q1).invert().multiply(_q2));
    this.lq[b2].copy(_q.copy(_q2).invert().multiply(_q3));
    this.lq[b3].copy(_q.copy(_q3).invert().multiply(_q4));
    void sc;
  }
}
