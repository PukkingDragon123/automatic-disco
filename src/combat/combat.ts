// COMBAT (V9 LEAD DECISIONS, PHYSICS): fights between beasts are physical. Every blow in the game (the wild's and the
// squads' melee through game/ai.ts strike, the rogue episodes' blows, combat.attack below) comes through the world's
// damage hook here and is given its weight:
//   KNOCKBACK  the blow's impulse (attacker's heft against the victim's, the kind of blow) moves the victim as a
//              speed change it slides out of, small bodies are lifted off their feet and land with a thud
//   STAGGER    the victim is stunned for a moment (the animator's stunned state) and leans away from the blow
//   GORE       the wound, the spray, bleeding (gore/gore.ts); a heavy blow tears a chunk out
//   DEATH      the killing blow's impulse goes into a ragdoll (combat/ragdoll.ts); the gore layer bleeds the body out
//              and on overkill severs or bursts it; the corpse stays to be butchered (gore/corpses.ts)
// PROJECTILES are physics bodies (quills, venom globs): fired on a ballistic arc, they hit what their path crosses (a
// swept test against the bodies along it) or land and lie.
//
// API (game.combat, window.__combat):
//   combat.attack(attacker, target, kind?, o?)  one blow now (archetypes' rogue attacks, the squads): kind 'bite' |
//       'claw' | 'horn' | 'ram' | 'kick' | 'stomp' | 'tail' (melee: in reach, else 0) or 'quill' | 'spit' (ranged:
//       a projectile body); o.dmg overrides the damage. Returns the damage dealt (0: out of reach / nothing).
//   combat.knock(c, imp, at?)                    an impulse (N s) on a live creature (rogue.ts BEAST_HIT.impulse)
//   combat.kindOf(c)                             the blow its body deals by default (horns gore, jaws bite ...)
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import { G, type PBody, type PhysicsWorld } from '../physics/world';
import type { Gore } from '../gore/gore';
import { goreSfx } from '../gore/sounds';
import type { Ragdolls } from './ragdoll';
import { kickDust } from '../juice/dust';
import { shakeStomp } from '../juice/shake';

export type AttackKind = 'bite' | 'claw' | 'horn' | 'ram' | 'kick' | 'stomp' | 'tail' | 'quill' | 'spit';
export const MELEE: Record<Exclude<AttackKind, 'quill' | 'spit'>, { dmg: number; knock: number; up: number; blunt: boolean; part: 'hips' | 'chest' | 'neck' }> = {
  bite: { dmg: 1, knock: 0.6, up: 0.15, blunt: false, part: 'neck' },
  claw: { dmg: 0.9, knock: 0.8, up: 0.2, blunt: false, part: 'chest' },
  horn: { dmg: 1.2, knock: 1.7, up: 0.55, blunt: false, part: 'chest' },
  ram: { dmg: 1.1, knock: 2.4, up: 0.4, blunt: true, part: 'chest' },
  kick: { dmg: 0.9, knock: 1.6, up: 0.3, blunt: true, part: 'hips' },
  stomp: { dmg: 1.3, knock: 1.1, up: 0.05, blunt: true, part: 'chest' },
  tail: { dmg: 0.8, knock: 1.3, up: 0.25, blunt: true, part: 'hips' },
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const _v = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

interface Knock { c: Creature; vx: number; vz: number; vy: number; h: number; lean: number; ax: number; az: number }
interface Blow { dir: THREE.Vector3; dv: number; kind: AttackKind; t: number; over: number; part: 'hips' | 'chest' | 'neck' }
interface Shot { body: PBody | null; kind: 'quill' | 'spit'; from: Creature; dmg: number; prev: THREE.Vector3; t: number; obj: THREE.Object3D | null; stuck: { c: Creature; bone: THREE.Bone; t: number } | null; done: boolean }

export class Combat {
  readonly knocks = new Map<Creature, Knock>();
  /** the last blow on each creature (the death hook aims the ragdoll and the gore with it) */
  readonly last = new WeakMap<Creature, Blow>();
  private shots: Shot[] = [];
  /** the blow being dealt by attack() right now (the damage hook reads its kind) */
  private cur: { a: Creature; t: Creature; kind: AttackKind } | null = null;
  P: PhysicsWorld | null = null;
  rag: Ragdolls | null = null;
  readonly stats = { blows: 0, deaths: 0, ragdolls: 0, shots: 0, ms: 0 };
  constructor(readonly g: Game, readonly gore: Gore) {}

  /** the blow a body deals by default: horns gore, a big jaw bites, a heavy body rams, the rest claw or kick */
  kindOf(c: Creature): AttackKind {
    const d = c.sp.design, gn = d.genes;
    if (gn.some((x) => /horn|antler|tusk/.test(x))) return 'horn';
    if (gn.some((x) => /fang|crushJaw|jaw|maw|beak/.test(x)) || c.diet === 'carn') return 'bite';
    if (gn.some((x) => /club|tail_/.test(x))) return 'tail';
    if (c.mass > 400) return 'ram';
    return Math.random() < 0.5 ? 'claw' : 'kick';
  }

  // ------------------------------------------------------------------ blows
  /** one blow from a on t now. Melee needs t in reach; ranged fires a projectile. Returns damage dealt */
  attack(a: Creature, t: Creature, kind?: AttackKind, o: { dmg?: number } = {}): number {
    if (!a || !t || a.dead || t.dead || a === t) return 0;
    const k = kind ?? this.kindOf(a);
    if (k === 'quill' || k === 'spit') { this.shoot(a, t, k, o.dmg); return 0; }
    const reach = a.st.reach + a.radius + t.radius + 0.8;
    if (Math.hypot(t.x - a.x, t.z - a.z) > reach) return 0;
    const M = MELEE[k];
    const dmg = o.dmg ?? a.st.attack * M.dmg * (0.6 + 0.4 * a.growth) * rnd(0.85, 1.15);
    if (a.atkAnim < 0) a.atkAnim = 0.45;
    a.face(t.x, t.z, 0.2);
    const hp0 = t.hp;
    this.cur = { a, t, kind: k };
    try { this.g.world.damage(t, dmg, a); } finally { this.cur = null; }
    return Math.max(0, hp0 - Math.max(0, t.hp));
  }
  /** an impulse (N s) on a live creature: a speed change it slides out of, lifted when it is light; true when taken */
  knock(c: Creature, imp: { x: number; y: number; z: number }, _at?: unknown): boolean {
    if (c.dead) { this.rag?.impulse(c, _v.set(imp.x, imp.y, imp.z)); return true; }
    if (c.canFly && c.air > 0.3) return false;
    const m = Math.max(1, c.mass);
    let vx = imp.x / m, vz = imp.z / m, vy = Math.max(0, imp.y / m);
    const hs = Math.hypot(vx, vz), cap = 7;
    if (hs > cap) { vx *= cap / hs; vz *= cap / hs; }
    vy = Math.min(vy, 4.5);
    let k = this.knocks.get(c);
    if (!k) { k = { c, vx: 0, vz: 0, vy: 0, h: 0, lean: 0, ax: 0, az: 0 }; this.knocks.set(c, k); }
    k.vx += vx; k.vz += vz;
    if (vy > 0.6 && k.h <= 0.001) k.vy = vy;
    const sp = Math.hypot(vx, vz);
    k.lean = Math.min(0.42, k.lean + sp * 0.06); if (sp > 0.01) { k.ax = vx / sp; k.az = vz / sp; }
    c.stunT = Math.max(c.stunT, Math.min(1.1, 0.18 + sp * 0.12 + (vy > 0.6 ? 0.4 : 0)));
    return true;
  }

  // ------------------------------------------------------------------ the world's hooks
  /** every hit in the world (world.damage): weight, stagger, the wound */
  onDamage(c: Creature, dealt: number, by: Creature | null) {
    if (dealt <= 0) return;
    const cur = this.cur && this.cur.t === c ? this.cur : null;
    if (!by) {
      // no blow (poison, a fall, a storm): it only bleeds a little when it is a real hurt
      if (dealt > 4 && c.mesh.visible) this.gore.wound(c, 2 + dealt * 0.1, 0.6);
      return;
    }
    this.stats.blows++;
    const kind = cur?.kind ?? this.kindOf(by);
    const M = kind === 'quill' || kind === 'spit' ? { knock: 0.35, up: 0.05, blunt: false, part: 'chest' as const } : MELEE[kind];
    const dir = new THREE.Vector3(c.x - by.x, 0, c.z - by.z); if (dir.lengthSq() < 1e-6) dir.set(Math.sin(by.yaw), 0, Math.cos(by.yaw)); dir.normalize();
    // the push: the attacker's heft against the victim's, how hard the blow landed
    const sev = Math.min(1.5, dealt / Math.max(6, c.maxHp * 0.3));
    const dv = Math.min(8, Math.sqrt(Math.max(1, by.mass) / Math.max(1, c.mass)) * M.knock * (0.8 + sev * 1.6));
    const over = c.hp < 0 ? -c.hp / Math.max(1, c.maxHp) : 0;
    this.last.set(c, { dir: dir.clone(), dv, kind, t: this.g.world.time, over, part: M.part });
    if (c.mesh.visible || c.mesh.position.distanceToSquared(this.g.cam.cam.position) < 120 * 120) this.gore.hit(c, dir, dealt, { blunt: M.blunt });
    if (c.hp > 0) this.knock(c, { x: dir.x * dv * c.mass, y: M.up * dv * c.mass, z: dir.z * dv * c.mass });
    // a heavy blow: the feet skid and the ground's own dust flies (juice/dust.ts)
    if ((M.blunt || dv > 2) && c.mesh.visible) kickDust(this.g, c.x, c.y + 0.08, c.z, Math.round(3 + Math.min(8, dv * 2)), { rx: c.radius * 0.6, rz: c.radius * 0.6, speed: 0.8 + dv * 0.35, up: 0.7, size: 1 + c.size * 0.4 });
  }
  /** a body comes down hard (a knocked beast landing, a ragdoll hitting the ground): a thud, the dust, a heavy one
   *  shakes the view */
  landed(c: { x: number; z: number; size: number; mass: number }, y: number, speed: number) {
    const g = this.g, v = g.audible(c.x, c.z) * Math.min(1, speed / 5);
    goreSfx('body-thud', Math.max(0.6, c.size), v);
    kickDust(g, c.x, y + 0.05, c.z, Math.round(4 + Math.min(10, speed * 1.5 + c.size * 2)), { rx: c.size * 0.4, rz: c.size * 0.4, speed: 0.9 + speed * 0.25, up: 0.6, size: 1.2 + c.size * 0.5 });
    if (c.mass > 250) shakeStomp(Math.min(1, (c.mass / 1500) * (speed / 4)), Math.hypot(c.x - g.cam.target.x, c.z - g.cam.target.z));
  }
  /** a blast (physics explode: a charge, a wall burst): the living bodies in it are thrown (the ragdolls and the
   *  pieces are physics bodies and get it from the blast itself) */
  blast(at: { x: number; z: number }, r: number, power: number) {
    this.g.world.near(at.x, at.z, r, (c) => {
      if (c.dead) return;
      const dx = c.x - at.x, dz = c.z - at.z, d = Math.hypot(dx, dz) || 0.01, k = Math.max(0, 1 - d / r), m = Math.max(1, c.mass);
      if (k <= 0) return;
      this.knock(c, { x: (dx / d) * power * k * m * 0.6, y: power * k * m * 0.3, z: (dz / d) * power * k * m * 0.6 });
    });
  }
  /** a death: the gore first (what it severs gets no bodies), then the ragdoll with the killing blow in it */
  onDeath(c: Creature, by: Creature | null) {
    this.stats.deaths++;
    const b = this.last.get(c), recent = b && this.g.world.time - b.t < 0.6;
    const dir = recent ? b!.dir : by ? _v.set(c.x - by.x, 0, c.z - by.z).normalize() : null;
    const k = this.knocks.get(c);
    const vel = new THREE.Vector3(k?.vx ?? 0, 0, k?.vz ?? 0).add(_u.set(c.vx, 0, c.vz).multiplyScalar(0.6));
    this.knocks.delete(c);
    c.air = 0;
    const violent = !!recent || !!by;
    if (violent) this.gore.die(c, dir ? dir.clone() : null, recent ? b!.over : 0, recent && !!(MELEE as Record<string, { blunt: boolean }>)[b!.kind]?.blunt);
    else this.gore.wound(c, 4, 1.5);
    if (this.rag) {
      const skin = this.gore.skinOf(c, false);
      const kick = recent && dir ? { part: b!.part, imp: _u.copy(dir).multiplyScalar(b!.dv * 0.9).setY(b!.dv * 0.35 + 0.8).multiplyScalar(Math.max(1, c.mass) * 0.5) } : null;
      if (recent && dir) vel.addScaledVector(dir, b!.dv * 0.6);
      try { if (this.rag.make(c, vel, kick, skin?.cut ?? new Set())) this.stats.ragdolls++; } catch (e) { console.error('ragdoll', e); }
    }
  }

  // ------------------------------------------------------------------ projectiles
  private mesh(kind: 'quill' | 'spit'): THREE.Object3D | null {
    if (kind === 'spit') return null;
    // a quill: a long keratin spike, dark-banded, tapering to a pale point
    const g = new THREE.CylinderGeometry(0.004, 0.016, 0.42, 5, 3).rotateX(Math.PI / 2);
    const pos = g.getAttribute('position'), col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i) / 0.42 + 0.5, band = Math.floor(z * 6) % 2 ? 0.55 : 0.85, tip = z > 0.82 ? 1.25 : 1; col[i * 3] = 0.52 * band * tip; col[i * 3 + 1] = 0.46 * band * tip; col[i * 3 + 2] = 0.36 * band * tip; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.castShadow = true;
    return m;
  }
  /** fire a quill or a glob of venom from a at t: a ballistic arc to where t is (led a little by its pace) */
  shoot(a: Creature, t: Creature, kind: 'quill' | 'spit', dmg?: number) {
    const P = this.P; if (!P) return;
    const h = a.sp.pheno.height * a.growth;
    const from = new THREE.Vector3(a.x + Math.sin(a.yaw) * a.radius, a.y + h * 0.75, a.z + Math.cos(a.yaw) * a.radius);
    const speed = kind === 'quill' ? 16 : 10;
    const to = new THREE.Vector3(t.x + t.vx * 0.3, t.y + t.sp.pheno.height * t.growth * 0.55, t.z + t.vz * 0.3);
    const d = to.clone().sub(from), dist = Math.hypot(d.x, d.z), T = Math.max(0.1, dist / speed);
    const vel = new THREE.Vector3(d.x / T, (d.y + 0.5 * 9.81 * T * T) / T, d.z / T);
    const obj = this.mesh(kind);
    if (obj) obj.quaternion.setFromUnitVectors(_u.set(0, 0, 1), vel.clone().normalize());
    const body = P.addBody({ kind: 'projectile', pos: from, rot: obj ? { x: obj.quaternion.x, y: obj.quaternion.y, z: obj.quaternion.z, w: obj.quaternion.w } : undefined, vel, shapes: [{ shape: { t: 'ball', r: kind === 'quill' ? 0.03 : 0.05 } }], density: 600, group: G.PROJECTILE, collide: G.TERRAIN | G.STATIC | G.TRUNK | G.DEBRIS, ccd: true, obj, expire: 'remove', damping: [0, 0.2] });
    this.shots.push({ body, kind, from: a, dmg: dmg ?? a.st.attack * (kind === 'quill' ? 0.55 : 0.4), prev: from.clone(), t: 0, obj, stuck: null, done: false });
    this.stats.shots++;
    goreSfx(kind === 'quill' ? 'shot-quill' : 'shot-spit', 1, this.g.audible(a.x, a.z));
    if (a.atkAnim < 0) a.atkAnim = 0.3;
  }
  private tickShots(dt: number) {
    const W = this.g.world;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt;
      if (s.stuck) {
        // a quill in the hide rides the bone it went into, then works loose and drops
        s.stuck.t -= dt;
        if (s.stuck.t <= 0 || s.stuck.c.dead && s.stuck.t < 6) { s.obj?.removeFromParent(); this.shots.splice(i, 1); }
        continue;
      }
      const b = s.body;
      if (!b || b.removed) { this.shots.splice(i, 1); continue; }
      const p = b.pos;
      if (s.kind === 'spit' && Math.random() < dt * 30) this.gore.spray.emit(p.x, p.y, p.z, rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3), 0.012, VENOM, 0.5);
      if (!s.done) {
        // what its path crossed since the last step
        const seg = _v.copy(p).sub(s.prev), L = seg.length();
        let hit: Creature | null = null, ht = 1;
        if (L > 1e-4) W.near((p.x + s.prev.x) / 2, (p.z + s.prev.z) / 2, L / 2 + 2.5, (c) => {
          if (c === s.from || c.dead) return;
          const cy = c.y + c.air + c.sp.pheno.height * c.growth * 0.5, r = c.radius * 0.85 + 0.05;
          const w = _u.set(c.x - s.prev.x, cy - s.prev.y, c.z - s.prev.z), tt = Math.max(0, Math.min(1, w.dot(seg) / (L * L)));
          const dx = s.prev.x + seg.x * tt - c.x, dy = s.prev.y + seg.y * tt - cy, dz = s.prev.z + seg.z * tt - c.z;
          if (dx * dx + dy * dy + dz * dz < r * r && tt < ht) { ht = tt; hit = c; }
        });
        if (hit) { this.impact(s, hit as Creature, _u.copy(s.prev).addScaledVector(seg, ht)); continue; }
        // it came down
        if (s.t > 0.15 && (b.speed() < 1.5 || p.y < this.g.world.surfaceY(p.x, p.z) + 0.12)) {
          s.done = true;
          if (s.kind === 'spit') { this.gore.splat(p.x, p.z, rnd(0.35, 0.55), VENOM.wet, { cell: 4 + Math.floor(Math.random() * 3), rot: Math.atan2(-b.vPrev.z, b.vPrev.x), stretch: 1.3 }); this.P?.remove(b); this.shots.splice(i, 1); continue; }
        }
      }
      s.prev.copy(p);
      if (s.t > 25) { this.P?.remove(b); this.shots.splice(i, 1); }
    }
  }
  private impact(s: Shot, c: Creature, at: THREE.Vector3) {
    const b = s.body!, v = b.vPrev.lengthSq() > 0.01 ? b.vPrev.clone() : _v.set(c.x - s.from.x, 0, c.z - s.from.z);
    this.cur = { a: s.from, t: c, kind: s.kind };
    try { this.g.world.damage(c, s.dmg, s.from); } finally { this.cur = null; }
    if (s.kind === 'spit') { c.poison = Math.max(c.poison, 4); this.gore.splat(c.x, c.z, 0.4, VENOM.wet, { cell: 5 }); }
    goreSfx('body-hit', 1.4, this.g.audible(c.x, c.z) * 0.7);
    // the quill sticks in: it rides the nearest bone
    if (s.kind === 'quill' && s.obj && !c.dead) {
      const bones = c.anim.bones; let best = bones[0], bd = Infinity;
      for (const bn of bones) { const d = bn.getWorldPosition(_u).distanceToSquared(at); if (d < bd) { bd = d; best = bn; } }
      const o = s.obj; b.obj = null; this.P?.remove(b);
      this.g.world.scene.add(o);
      o.position.copy(at).addScaledVector(v.normalize(), 0.12);
      o.quaternion.setFromUnitVectors(_u.set(0, 0, 1), v);
      best.attach(o);
      s.stuck = { c, bone: best, t: 8 };
      s.body = null;
      return;
    }
    this.P?.remove(b);
    const i = this.shots.indexOf(s); if (i >= 0) this.shots.splice(i, 1);
  }

  // ------------------------------------------------------------------ per frame
  /** knockbacks slide out (before the bodies are drawn) */
  update(dt: number) {
    const t0 = performance.now(), W = this.g.world, R = this.g.region;
    for (const [c, k] of this.knocks) {
      if (c.dead || !W.creatures.includes(c)) { this.knocks.delete(c); continue; }
      if (dt > 0) {
        const nx = Math.max(0.6, Math.min(R.N - 0.6, c.x + k.vx * dt)), nz = Math.max(0.6, Math.min(R.N - 0.6, c.z + k.vz * dt));
        const a = Math.floor(c.z) * R.N + Math.floor(c.x), b = Math.floor(nz) * R.N + Math.floor(nx);
        if (a === b || W.pather.canStep(a, b, c.walker)) { c.x = nx; c.z = nz; } else { k.vx *= -0.2; k.vz *= -0.2; }
        // in the air: no grip; on the ground: the feet dig in
        if (k.h > 0 || k.vy > 0) { k.vy -= 9.81 * dt; k.h = Math.max(0, k.h + k.vy * dt); if (k.h <= 0 && k.vy < 0) { if (k.vy < -2.2) this.landed(c, W.surfaceY(c.x, c.z), -k.vy); k.vy = 0; } }
        const fr = Math.exp(-dt * (k.h > 0 ? 0.6 : 5.5));
        k.vx *= fr; k.vz *= fr;
        k.lean *= Math.exp(-dt * 3.2);
      }
      if (!c.canFly) { c.air = k.h; c.y = W.surfaceY(c.x, c.z); }
      // the stagger: the body leans away from the blow
      const m = c.mesh;
      if (k.lean > 0.01) { _q.setFromAxisAngle(_u.set(k.az, 0, -k.ax), k.lean); m.quaternion.setFromEuler(_e.set(0, c.yaw, 0)).premultiply(_q); m.position.set(c.x, c.y + c.air, c.z); }
      else { m.rotation.x = 0; m.rotation.z = 0; }
      if (Math.hypot(k.vx, k.vz) < 0.05 && k.h <= 0 && k.lean < 0.01) { m.rotation.x = 0; m.rotation.z = 0; if (!c.canFly) c.air = 0; this.knocks.delete(c); }
    }
    this.tickShots(dt);
    this.stats.ms = this.stats.ms * 0.9 + (performance.now() - t0) * 0.1;
  }
  dispose() { for (const s of this.shots) { if (s.body) this.P?.remove(s.body); s.obj?.removeFromParent(); } this.shots.length = 0; }
}

import { type Fluid } from '../gore/fluids';
/** a venom glob's colour: a yellow-green bile */
export const VENOM: Fluid = { wet: 0x6a7a1a, deep: 0x3a4410, dry: 0x2e3412, flesh: 0, fat: 0, fascia: 0, bone: 0, mist: 0x7a8a2a, ichor: true };
void UP;
