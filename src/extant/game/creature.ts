// An animal in the valley: its species and genome, its body (body.ts contract), its stomach and vitals, its place in a
// group, and the locomotion every animal shares (the AI or the player sets `want`, a desired velocity, and a gait;
// this turns it into motion: acceleration by mass, slopes, water and swimming, the body's own speed limits).
import * as THREE from 'three';
import type { CreatureBody, Gait } from '../body';
import { SPECIES, growth, stageOf, sizeK, type SpeciesDef } from '../sim/species';
import { Stomach, stomachCap, bowelCap } from '../sim/stomach';
import { Vitals } from '../sim/vitals';
import { tk, tr, type Genome } from '../sim/genome';
import { clamp } from '../../core/rand';
import type { HollowRiver } from './world';

export type Mode = 'idle' | 'wander' | 'graze' | 'browse' | 'drink' | 'eat' | 'flee' | 'stalk' | 'chase' | 'sleep' | 'follow' | 'hold' | 'patrol'
  | 'ambush' | 'scavenge' | 'investigate' | 'court' | 'challenge' | 'guard' | 'migrate' | 'posture' | 'leave';
export interface Order { kind: 'follow' | 'hold' | 'hunt' | 'scatter' | 'move'; at?: THREE.Vector3; target?: Creature | null; t: number }
let seq = 0;

export class Creature {
  readonly id: string;
  readonly sp: SpeciesDef;
  body: CreatureBody | null = null;
  readonly pos = new THREE.Vector3(); readonly vel = new THREE.Vector3(); readonly want = new THREE.Vector3();
  face = 0; gait: Gait = 'walk';
  vit: Vitals; st: Stomach;
  /** 0 = wild loner; the player's group is 1; herds and packs get their own */
  group = 0; isPlayer = false; leader = false;
  bond = 55; dominance = 0.5;
  order: Order | null = null;
  // AI
  mode: Mode = 'idle'; modeT = 0; think = Math.random() * 0.5;
  target: Creature | null = null; goal: THREE.Vector3 | null = null; food: unknown = null;
  home = new THREE.Vector3();
  fear = 0; alarmT = 0; threat: Creature | null = null;
  // life
  dead = false; deadT = 0; killer: Creature | null = null; carcass = false;
  attackCd = 0; stunT = 0; busy = 0; sleeping = false; dodgeT = 0;
  parents: [string, string] | null = null;
  /** scent: the last minute of positions, every 1.5 s (x, z, t) */
  readonly trail: number[] = []; private trailT = 0;
  /** a hatchling follows this one */
  mother: Creature | null = null;
  /** animation time owed to a far body (drawn every few frames); the juvenile milestone counted */
  animAcc = 0; juvSeen = false;
  constructor(spId: string, readonly g: Genome, public age: number, readonly sex: 'f' | 'm') {
    this.id = spId + '-' + (++seq);
    this.sp = SPECIES[spId];
    this.vit = new Vitals(this.sp, g);
    const am = this.sp.mass * sizeK(g);
    this.st = new Stomach(stomachCap(am, this.sp.diet.plant), bowelCap(am));
  }
  get adultMass() { return this.sp.mass * sizeK(this.g); }
  get mass() { return this.adultMass * growth(this.age); }
  get lenK() { return Math.cbrt(growth(this.age) * sizeK(this.g)); }
  get length() { return this.sp.length * this.lenK; }
  get height() { return this.length * (this.sp.body.plan === 'biped' ? 0.42 : 0.3); }
  get radius() { return Math.max(0.25, this.length * 0.22); }
  get reach() { return this.length * 0.5 + 0.4; }
  get stage() { return stageOf(this.age); }
  get adult() { return this.age >= 0.25; }
  get alive() { return !this.dead; }
  /** combat strength (dominance, threat display): mass, weapons, health */
  get strength() { return Math.cbrt(this.mass) * (0.5 + this.sp.bite * tk(this.g, 'bite') + this.sp.armour) * (0.4 + this.vit.health / 160); }
  /** the stomach's capacity follows the body as it grows */
  syncSize() { const m = this.mass; this.st.cap = stomachCap(m, this.sp.diet.plant + (tr(this.g, 'diet') - 0.5) * 0.3); this.st.bowelCap = bowelCap(m); }
  topSpeed(g: Gait) {
    const s = this.sp.speed[g] * tk(this.g, 'speed', 0.88, 1.12) * this.vit.speedK * (0.45 + 0.55 * Math.min(1, this.age / 0.3));
    return g === 'run' && this.vit.stamina < 5 ? this.sp.speed.trot : s;
  }
  /** integrate motion toward `want` (m/s, the gait's limit applies) */
  move(dt: number, W: HollowRiver) {
    if (this.dead) { this.vel.multiplyScalar(Math.max(0, 1 - dt * 6)); return; }
    const depth = W.depth(this.pos.x, this.pos.z), swim = depth > this.height * 0.7;
    this.gait = swim ? 'swim' : this.gait === 'swim' ? 'walk' : this.gait;
    let lim = this.topSpeed(this.gait);
    if (!swim && depth > 0.2) lim *= clamp(1 - depth / Math.max(0.3, this.height) * 0.6, 0.35, 1);
    if (this.stunT > 0 || this.busy > 0) lim *= 0.15;
    const w = this.want, wl = Math.hypot(w.x, w.z);
    const tx = wl > lim ? w.x / wl * lim : w.x, tz = wl > lim ? w.z / wl * lim : w.z;
    const acc = 14 / Math.cbrt(Math.max(1, this.mass) / 60) * dt;
    const dx = tx - this.vel.x, dz = tz - this.vel.z, dl = Math.hypot(dx, dz);
    if (dl > acc) { this.vel.x += dx / dl * acc; this.vel.z += dz / dl * acc; } else { this.vel.x = tx; this.vel.z = tz; }
    // slopes too steep to climb hold the animal back
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    const rise = W.height(nx, nz) - W.height(this.pos.x, this.pos.z), run = Math.hypot(this.vel.x, this.vel.z) * dt;
    if (run > 1e-4 && rise / run > 1.1) { this.vel.multiplyScalar(0.2); }
    this.pos.x = clamp(this.pos.x + this.vel.x * dt, 6, 594); this.pos.z = clamp(this.pos.z + this.vel.z * dt, 6, 594);
    this.pos.y = W.height(this.pos.x, this.pos.z);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > 0.3 && !this.lockFace) this.face = Math.atan2(this.vel.x, this.vel.z);
    // scent trail
    this.trailT += dt;
    if (this.trailT > 1.5) { this.trailT = 0; this.trail.push(this.pos.x, this.pos.z, performance.now() / 1000); if (this.trail.length > 120) this.trail.splice(0, 3); }
  }
  /** the player faces the mouse instead of the way it moves */
  lockFace = false;
  /** activity level for the vitals (0 rest .. 3.5 fight) */
  activity(): number {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (this.attackCd > 0.2) return 3.5;
    if (this.gait === 'run' && sp > this.sp.speed.trot) return 3;
    if (sp > this.sp.speed.walk * 1.2) return 2;
    return sp > 0.2 ? 1 : 0;
  }
  dist(o: { x: number; z: number } | Creature) { const p = o instanceof Creature ? o.pos : o; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
}
