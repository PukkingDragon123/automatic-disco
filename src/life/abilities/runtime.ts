// The weird abilities at work in a world: who has what (their design's carriers and genes), when the AI reaches for
// one (a threat on it, a hunt, the herd under attack), what it costs (food, blood, a life) and its cooldown, what it
// does (damage, a status, a knock, a cloud, a decoy, a volley of quills) and how it looks and sounds.
//
// API (one Abilities per world; src/fauna/system.ts makes it and hooks it into game/ai.ts):
//   A.of(c)                      ability ids this creature has (cached per design)
//   A.use(c, id, target?, o?)    fire one now (o.free skips the cooldown and the cost: QA, scripted moments)
//   A.think(c)                   the AI trigger, run after each think: true when it used one
//   A.update(dt)                 per frame: statuses, clouds, lures, camouflage, decoys, quills, globs
//   A.ready(c, id) / A.cooldownLeft(c, id) / A.statusOf(c) / A.has(c, status)
//   A.on(fn)                     every use: { id, by, target, x, z, trigger }   (the host also gets 'fauna-ability')
//   A.allowSacrifice(c)          owned beasts self-detonate only when this says so (beast squads); default never
//   A.wild                       false keeps the wild from using any (a calm stretch)
// A self-detonation emits 'fauna-remnant' { id, sp, x, z, yields } and leaves the husk as a carcass to harvest.
import * as THREE from 'three';
import type { Creature } from '../../game/creature';
import { ABILITIES, abilitiesOfDesign, type AbilityDef, type Status, type SelfStatus, type Trigger } from './defs';
import { socketPos, centre, Sprays, Quills, makeTail, wriggle, jet, cloud, ring, dust, groundColour, type Decoy } from './fx';
import { play } from './sounds';
import type { FaunaHost } from './host';
import { daylight } from '../../game/daylight';
import { setGlow } from '../courtship/display';

interface Eff { s: Status; t: number; dur: number; by: number; next: number }
interface Cloud { x: number; y: number; z: number; r: number; t: number; life: number; s: Status; dur: number; by: number }
interface Self { c: Creature; s: SelfStatus; t: number; dur: number; col: number; tick: number; ground: number }
interface Timer { at: number; fn: () => void }
export interface AbilityEvent { id: string; by: Creature; target: Creature | null; x: number; z: number; trigger: Trigger | 'manual' }

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const isCreature = (x: unknown): x is Creature => !!x && typeof x === 'object' && 'sp' in (x as object) && 'mind' in (x as object);
const dist = (a: Creature, b: Creature) => Math.hypot(a.x - b.x, a.z - b.z);
const HOSTILE = new Set(['hunt', 'attack', 'stalk', 'ambush']);

export class Abilities {
  private cd = new WeakMap<Creature, Record<string, number>>();
  private stat = new Map<Creature, Eff[]>();
  private selfs: Self[] = [];
  private clouds: Cloud[] = [];
  private decoys: Decoy[] = [];
  private fooled = new Map<Creature, Decoy>();
  private tossed: { c: Creature; vy: number }[] = [];
  private regrow: { c: Creature; bone: number; at: number }[] = [];
  private timers: Timer[] = [];
  private cache = new WeakMap<object, string[]>();
  private listeners: ((e: AbilityEvent) => void)[] = [];
  readonly sprays: Sprays;
  readonly quills: Quills;
  allowSacrifice: (c: Creature) => boolean = () => false;
  wild = true;
  /** every use, for the QA and the codex */
  readonly log: { id: string; by: number; t: number; target: number }[] = [];

  constructor(readonly host: FaunaHost) {
    this.sprays = new Sprays(host);
    this.quills = new Quills(host);
  }
  get now() { return this.host.world.time; }
  on(fn: (e: AbilityEvent) => void) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }

  // ------------------------------------------------------------------------------------------ who has what
  of(c: Creature): string[] {
    const d = c.sp.design;
    let l = this.cache.get(d);
    if (!l) { l = abilitiesOfDesign(d as unknown as Parameters<typeof abilitiesOfDesign>[0]); this.cache.set(d, l); }
    return l;
  }
  cooldownLeft(c: Creature, id: string) { return Math.max(0, (this.cd.get(c)?.[id] ?? -1e9) - this.now); }
  ready(c: Creature, id: string) { return this.cooldownLeft(c, id) <= 0; }
  canPay(c: Creature, a: AbilityDef) {
    if (a.cost.hunger && c.energy < a.cost.hunger + 0.08) return false;
    if (a.cost.blood && c.hp < c.maxHp * (a.cost.blood + 0.15)) return false;
    if (a.minLen && c.size < a.minLen) return false;
    return true;
  }
  statusOf(c: Creature): readonly Eff[] { return this.stat.get(c) ?? []; }
  has(c: Creature, s: Status | SelfStatus) { return (this.stat.get(c)?.some((e) => e.s === s) ?? false) || this.selfs.some((x) => x.c === c && x.s === s); }

  // ------------------------------------------------------------------------------------------ the AI trigger
  think(c: Creature): boolean {
    if (c.dead || c.stunT > 0 || c.mind === 'held' || c.air > 0.3 && !c.canFly) return false;
    const ids = this.of(c); if (!ids.length) return false;
    if (c.faction === 'wild' && !this.wild) return false;
    const W = this.host.world;
    let trig: Trigger | null = null, tgt: Creature | null = null;
    const t = W.get(c.target);
    if (t && !t.dead) {
      if (c.mind === 'flee' || c.mind === 'curl') { trig = 'threat'; tgt = t; }
      else if (c.mind === 'hunt' || c.mind === 'stalk' || c.mind === 'ambush') { trig = 'hunt'; tgt = t; }
      else if (c.mind === 'attack') { trig = t.target === c.id ? 'threat' : 'defend'; tgt = t; }
    }
    // a herd member under attack close by: defend it
    if (!trig && c.herd && c.mind !== 'sleep') {
      W.near(c.x, c.z, 12, (o) => {
        if (tgt || o.dead || o.herd === c.herd || !HOSTILE.has(o.mind)) return;
        const v = W.get(o.target);
        if (v && !v.dead && v.herd === c.herd) { tgt = o; trig = 'defend'; }
      });
    }
    if (!trig || !tgt) return false;
    const T = tgt as Creature, d = dist(c, T);
    for (const id of ids) {
      const a = ABILITIES[id];
      if (!a || !a.triggers.includes(trig) || !this.ready(c, id) || !this.canPay(c, a)) continue;
      if (d > a.reach + c.radius + T.radius) continue;
      if (a.cost.life) {
        // a worker gives its life for the herd: only against a real danger, close, and not every time
        if (c.faction !== 'wild' && !this.allowSacrifice(c)) continue;
        if (T.mass < c.mass * 1.5 || d > a.reach || Math.random() > (c.hp < c.maxHp * 0.5 ? 0.6 : 0.25)) continue;
      }
      if (id === 'sun_mirror' && daylight.k < 0.45) continue;
      if (id === 'tail_drop' && (!c.anim.rig.tail.length || c.severed.includes(c.anim.rig.tail[0]))) continue;
      if ((id === 'chroma_camo' || id === 'glow_lure') && this.selfs.some((s) => s.c === c)) continue;
      if (Math.random() > 0.65) continue;
      return this.use(c, id, T, { trigger: trig });
    }
    return false;
  }

  // ------------------------------------------------------------------------------------------ using one
  use(c: Creature, id: string, target?: Creature | THREE.Vector3 | null, o: { free?: boolean; trigger?: Trigger | 'manual' } = {}): boolean {
    const a = ABILITIES[id];
    if (!a || c.dead) return false;
    if (!o.free && (!this.ready(c, id) || !this.canPay(c, a))) return false;
    const rec = this.cd.get(c) ?? {}; rec[id] = this.now + a.cooldown; this.cd.set(c, rec);
    if (!o.free) {
      if (a.cost.hunger) c.energy = Math.max(0, c.energy - a.cost.hunger);
      if (a.cost.blood) c.hp = Math.max(1, c.hp - c.maxHp * a.cost.blood);
    }
    const tc = isCreature(target) ? target : null;
    const T = tc ? centre(tc, new THREE.Vector3()) : target ? (target as THREE.Vector3).clone() : centre(c, new THREE.Vector3()).add(_a.set(Math.sin(c.yaw) * 3, 0, Math.cos(c.yaw) * 3));
    // square up to it (the tail weapons aim over the shoulder, so those keep their heading)
    if (a.socket !== 'tail' && a.socket !== 'back' && a.effect.k !== 'self') c.yaw = Math.atan2(T.x - c.x, T.z - c.z);
    const from = socketPos(c, a.socket, new THREE.Vector3());
    const dir = _d.copy(T).sub(from); dir.y = Math.max(dir.y, 0); dir.normalize();
    const vol = this.host.audible(c.x, c.z), k = Math.max(0.5, Math.min(2, c.size));
    for (const s of a.look.snd ?? []) play(s, k, vol);
    this.fire(a, c, from, T.clone(), dir.clone(), tc);
    const ev: AbilityEvent = { id, by: c, target: tc, x: c.x, z: c.z, trigger: o.trigger ?? 'manual' };
    this.log.push({ id, by: c.id, t: this.now, target: tc?.id ?? 0 });
    if (this.log.length > 200) this.log.shift();
    for (const f of this.listeners) f(ev);
    this.host.emit?.('fauna-ability', { id, by: c.id, target: tc?.id ?? 0, x: c.x, z: c.z });
    return true;
  }
  private after(sec: number, fn: () => void) { this.timers.push({ at: this.now + sec, fn }); }

  /** what each kind of ability does and how it looks */
  private fire(a: AbilityDef, c: Creature, from: THREE.Vector3, T: THREE.Vector3, dir: THREE.Vector3, tc: Creature | null) {
    const H = this.host, fx = H.fx, W = H.world, E = a.effect, col = a.look.col, col2 = a.look.col2 ?? col;
    const inReach = (o: Creature) => dist(c, o) <= a.reach + c.radius + o.radius;
    switch (a.look.fx) {
      case 'eyeJets': {
        // two jets, one from each eyelid, arcing at the face of what threatens it
        for (const side of [0, 1]) {
          const e = socketPos(c, 'eyes', new THREE.Vector3(), side);
          const d2 = _e.copy(T).sub(e); const flat = Math.hypot(d2.x, d2.z) || 1;
          const v = new THREE.Vector3(d2.x / flat, 0.42, d2.z / flat).normalize();
          jet(H, e, v, (E as { speed: number }).speed, 14, col, col2, { cone: 0.045, size: 1.3 });
          for (let i = 0; i < 3; i++) this.sprays.glob(e, v.clone().multiplyScalar((E as { speed: number }).speed * rnd(0.75, 1.05)).add(_a.set(rnd(-0.2, 0.2), rnd(-0.2, 0.3), rnd(-0.2, 0.2))), col, rnd(0.014, 0.024));
        }
        c.fx.flash.value = Math.max(c.fx.flash.value, 0.35); c.fx.flashCol.value.setHex(0xa02a20);
        if (tc && inReach(tc)) this.after(0.22, () => this.strike(a, c, tc, dir));
        break;
      }
      case 'spit': case 'oilVomit': {
        const n = a.look.fx === 'spit' ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const v = new THREE.Vector3(dir.x, 0.18 + (a.look.fx === 'oilVomit' ? 0.12 : 0), dir.z).normalize();
          if (n === 2) v.applyAxisAngle(_a.set(0, 1, 0), (i ? 1 : -1) * 0.06);
          const sp = (E as { speed: number }).speed;
          jet(H, from, v, sp, a.look.fx === 'spit' ? 12 : 22, col, col2, { cone: a.look.fx === 'spit' ? 0.04 : 0.11, size: a.look.fx === 'spit' ? 1.2 : 2.2 });
          for (let j = 0; j < (a.look.fx === 'spit' ? 3 : 6); j++) this.sprays.glob(from, v.clone().multiplyScalar(sp * rnd(0.7, 1.05)).add(_a.set(rnd(-0.25, 0.25), rnd(-0.1, 0.4), rnd(-0.25, 0.25))), j % 2 ? col : col2, a.look.fx === 'spit' ? rnd(0.012, 0.02) : rnd(0.025, 0.04));
        }
        c.atkAnim = 0.05;
        if (tc && inReach(tc)) this.after(0.25, () => this.strike(a, c, tc, dir));
        break;
      }
      case 'boilSpray': {
        // pulses: the chamber pops several times a second, each a scalding white jet with a steam puff
        for (let p = 0; p < 6; p++) this.after(p * 0.09, () => {
          if (c.dead) return;
          const f2 = socketPos(c, 'tail', new THREE.Vector3());
          const v = _e.copy(T).sub(f2); v.y = Math.max(0.2, v.y + 0.4); v.normalize();
          jet(H, f2, v, 7, 10, col, col2, { cone: 0.09, size: 1.6 });
          fx.spray(f2.x, f2.y, f2.z, v.x, v.y + 0.8, v.z, 5, 0xe8e8e0, { speed: 1.2, cone: 0.5, size: 5, life: 1.4, grav: -0.6, drag: 2.5 });
          if (p % 2 === 0) play('ab-pop', 1.6, H.audible(c.x, c.z) * 0.5);
        });
        this.after(0.2, () => this.coneHit(a, c, from, dir));
        break;
      }
      case 'arcs': {
        const wet = W.region.isWater(c.x, c.z), R = a.reach * (wet ? 1.5 : 1);
        const body = centre(c, new THREE.Vector3());
        for (let p = 0; p < 3; p++) this.after(p * 0.12, () => {
          if (c.dead) return;
          centre(c, body);
          c.fx.flash.value = 1; c.fx.flashCol.value.setHex(0x9ad8ff);
          for (let i = 0; i < 5; i++) { const q = body.clone().add(_a.set(rnd(-1, 1), rnd(-0.4, 0.8), rnd(-1, 1)).multiplyScalar(c.size * 0.6)); fx.arc(body, q, 0.18, col, 0.5); }
          W.near(c.x, c.z, R, (o) => { if (o !== c && !o.dead) fx.arc(body, centre(o, new THREE.Vector3()), 0.22, col2, 0.45); });
          fx.burst(body.x, body.y, body.z, 14, col, { glow: true, speed: 2.5, up: 1, size: 1.6, life: 0.3, grav: 0 });
        });
        this.after(0.05, () => this.blast(a, c, centre(c, new THREE.Vector3()), R, wet ? 1.6 : 1));
        break;
      }
      case 'inkCloud': {
        // the cloud goes out between it and the threat, and it slips away inside
        const b = centre(c, new THREE.Vector3()).add(_a.set(dir.x * -0.2, 0, dir.z * -0.2));
        const E2 = E as unknown as { radius: number; life: number; dur: number };
        cloud(H, b.x, b.y - 0.2, b.z, E2.radius, 70, col, col2);
        this.after(0.3, () => cloud(H, b.x + dir.x * 0.8, b.y, b.z + dir.z * 0.8, E2.radius, 50, col, col2));
        H.gore()?.splat(c.x, c.z, 1.6, 0x14101a, { cell: 2, grow: 0.6 });
        this.clouds.push({ x: b.x, y: b.y, z: b.z, r: E2.radius, t: 0, life: (E as { life: number }).life, s: 'blinded', dur: E2.dur, by: c.id });
        if (tc) { c.target = tc.id; c.mind = 'flee'; c.fleeT = 5; c.path = null; c.plan = null; }
        break;
      }
      case 'spores': {
        const E2 = E as unknown as { radius: number; life: number; dur: number };
        const at = from.clone().addScaledVector(dir, 1.2);
        // two heaving coughs, each a gold puff off the moss
        for (let p = 0; p < 2; p++) this.after(p * 0.45, () => {
          const m = socketPos(c, 'mouth', new THREE.Vector3());
          fx.spray(m.x, m.y, m.z, dir.x, 0.3, dir.z, 26, col, { speed: 3, cone: 0.4, size: 4, life: 3.5, grav: -0.1, drag: 1.8 });
          cloud(H, at.x, at.y, at.z, E2.radius * 0.8, 40, col, col2);
          const b = socketPos(c, 'back', new THREE.Vector3());
          fx.spray(b.x, b.y, b.z, 0, 1, 0, 18, col, { speed: 1.4, cone: 0.7, size: 3.5, life: 3, grav: -0.1, drag: 1.6 });
          if (p) play('ab-cough', Math.max(0.6, c.size), H.audible(c.x, c.z));
        });
        this.clouds.push({ x: at.x, y: at.y, z: at.z, r: E2.radius, t: 0, life: E2.life, s: 'confused', dur: E2.dur, by: c.id });
        break;
      }
      case 'quills': {
        // the rattle, then the lash: a fan of barbed quills off the back at the target
        c.fx.flash.value = 0.4; c.fx.flashCol.value.setHex(0xe0d4b0);
        const E2 = E as { n: number; speed: number; dmg: number };
        this.after(0.35, () => {
          if (c.dead) return;
          play('ab-whoosh', 1, H.audible(c.x, c.z));
          for (let i = 0; i < E2.n; i++) {
            const b = socketPos(c, 'back', new THREE.Vector3()).add(_a.set(rnd(-0.15, 0.15), rnd(0, 0.1), rnd(-0.15, 0.15)).multiplyScalar(c.size));
            const d2 = _e.copy(T).sub(b); const flat = Math.hypot(d2.x, d2.z) || 1;
            const tt = flat / E2.speed, vy = (d2.y + 4.9 * tt * tt) / Math.max(0.05, tt);
            const v = new THREE.Vector3(d2.x / flat * E2.speed, vy, d2.z / flat * E2.speed).add(_a.set(rnd(-1.2, 1.2), rnd(-0.6, 0.8), rnd(-1.2, 1.2)));
            this.quills.fire(c, b, v, E2.dmg);
          }
        });
        break;
      }
      case 'lure': this.selfStart(c, 'luring', (E as { dur: number }).dur, col); break;
      case 'chroma': this.selfStart(c, 'camouflaged', (E as { dur: number }).dur, col); break;
      case 'shock': {
        // the claw (here the jaw) slams: a cavitation flash at the mouth, a shock ring, dust thrown off the ground
        c.atkAnim = 0.3;
        const m = from.clone().addScaledVector(dir, 0.3);
        fx.burst(m.x, m.y, m.z, 18, 0xffffff, { glow: true, speed: 0.6, up: 0.3, size: 2.2, life: 0.12, grav: 0 });
        ring(H, m.x, m.y - 0.1, m.z, a.reach * 0.7, col, 46, true, 2);
        for (let i = 0; i < 3; i++) this.after(0.03 * i, () => ring(H, m.x + dir.x * (i + 1), W.region.heightAt(m.x + dir.x * (i + 1), m.z + dir.z * (i + 1)), m.z + dir.z * (i + 1), 0.8 + i * 0.6, col2, 18, false, 2.2));
        dust(H, m.x + dir.x * 2, m.z + dir.z * 2, 1.5, 16);
        H.physics()?.explode({ x: m.x + dir.x * 1.5, y: m.y, z: m.z + dir.z * 1.5 }, 2.5, 3);
        H.shake?.(0.03, 0.2);
        this.coneHit(a, c, from, dir);
        break;
      }
      case 'quake': {
        // it rears and slams down both forefeet: a ring of dust and clods runs out, the ground jumps
        c.atkAnim = 0.05; c.stunT = Math.max(c.stunT, 0.45);
        this.after(0.32, () => {
          if (c.dead) return;
          const x = c.x, z = c.z, y = W.region.heightAt(x, z);
          play('ab-thud', Math.max(0.6, c.size * 0.8), H.audible(x, z));
          for (let i = 0; i < 3; i++) this.after(i * 0.07, () => ring(H, x, y, z, a.reach * (0.5 + i * 0.25), i ? col2 : col, 56, false, 5 - i));
          dust(H, x, z, a.reach * 0.6, 40);
          const P = H.physics() as (ReturnType<FaunaHost['physics']> & { chips?: { spray(k: string, at: { x: number; y: number; z: number }, n: number, o?: object): void } }) | null;
          P?.chips?.spray('dirt', { x, y: y + 0.1, z }, 26, { speed: 4, spread: 0.9, up: 3 });
          P?.explode({ x, y, z }, a.reach, 4);
          H.shake?.(0.06, 0.35);
          this.blast(a, c, new THREE.Vector3(x, y + 0.3, z), a.reach, 1);
        });
        break;
      }
      case 'tailDrop': {
        const rig = c.anim.rig, bi = rig.tail[0];
        const at = socketPos(c, 'tail', new THREE.Vector3());
        if (bi !== undefined && c.anim.bones[bi]) {
          c.mesh.updateMatrixWorld(true); c.anim.bones[bi].getWorldPosition(at);
          c.anim.bones[bi].scale.setScalar(1e-4); c.severed.push(bi);
          this.regrow.push({ c, bone: bi, at: this.now + 90 });
        }
        const back = new THREE.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw));
        // the tail comes off at the rump: a socket or bone that resolves off the body (a model still loading, a rig
        // whose bones are not yet posed) would drop it in mid-air, even against the camera, so it falls back there
        const rumpY = c.y + c.air + Math.max(0.12, c.sp.pheno.height * c.growth * 0.45);
        if (!Number.isFinite(at.x + at.y + at.z) || Math.hypot(at.x - c.x, at.z - c.z) > c.radius + c.size * 0.9 + 0.5 || Math.abs(at.y - rumpY) > c.size + 0.6)
          at.set(c.x - back.x * (c.radius + 0.05), rumpY, c.z - back.z * (c.radius + 0.05));
        const d = makeTail(H, c, at, back);
        this.decoys.push(d);
        fx.spray(at.x, at.y, at.z, -back.x, 0.6, -back.z, 18, col, { speed: 2, cone: 0.5, size: 2, life: 0.6, grav: 9 });
        H.gore()?.splat(at.x, at.z, 0.35, col, { cell: 5 });
        // whatever was after it goes for the thrashing tail
        if (tc) { this.fooled.set(tc, d); tc.target = 0; tc.mind = 'wander'; tc.goalX = d.x; tc.goalZ = d.z; tc.path = null; }
        W.near(c.x, c.z, 10, (o) => { if (o !== c && !o.dead && o.target === c.id && HOSTILE.has(o.mind)) { this.fooled.set(o, d); o.target = 0; o.mind = 'wander'; o.goalX = d.x; o.goalZ = d.z; o.path = null; } });
        c.mind = 'flee'; c.target = tc?.id ?? 0; c.fleeT = 5; c.path = null;
        break;
      }
      case 'mirror': {
        // a hard white flash off the crest, a beam of light at the eyes
        const h = socketPos(c, 'head', new THREE.Vector3());
        fx.burst(h.x, h.y, h.z, 24, 0xffffff, { glow: true, speed: 0.4, up: 0.2, size: 3.2, life: 0.35, grav: 0 });
        const n = 18;
        for (let i = 0; i < n; i++) { const p = h.clone().lerp(T, i / n); fx.burst(p.x, p.y, p.z, 1, col, { glow: true, speed: 0.1, up: 0, size: 2.4, life: 0.25 + i * 0.01, grav: 0 }); }
        this.coneHit(a, c, h, dir);
        break;
      }
      case 'burst': this.detonate(a, c, dir); break;
    }
  }

  // ------------------------------------------------------------------------------------------ resolving effects
  private strike(a: AbilityDef, c: Creature, o: Creature, dir: THREE.Vector3) {
    if (o.dead) return;
    const E = a.effect as { dmg: number; status?: Status; dur?: number };
    if (E.dmg > 0) this.host.world.damage(o, E.dmg, c);
    if (E.status) this.apply(o, E.status, E.dur ?? 3, c);
    // the target wears it: a flash of the fluid's colour, a splat at its feet
    o.fx.flash.value = Math.max(o.fx.flash.value, 0.7); o.fx.flashCol.value.setHex(a.look.col);
    this.host.gore()?.splat(o.x + rnd(-0.3, 0.3), o.z + rnd(-0.3, 0.3), 0.4 + o.radius * 0.5, a.look.col, { cell: 4 + Math.floor(Math.random() * 4), rot: Math.atan2(dir.z, dir.x), stretch: 1.3 });
  }
  private coneHit(a: AbilityDef, c: Creature, from: THREE.Vector3, dir: THREE.Vector3) {
    const E = a.effect as { dmg: number; status?: Status; dur?: number; half: number };
    const cosH = Math.cos(E.half ?? 0.5);
    this.host.world.near(c.x, c.z, a.reach + 2, (o) => {
      if (o === c || o.dead) return;
      const dx = o.x - from.x, dz = o.z - from.z, d = Math.hypot(dx, dz);
      if (d > a.reach + o.radius || (dx * dir.x + dz * dir.z) / (d || 1) < cosH) return;
      if (E.dmg > 0) this.host.world.damage(o, E.dmg * (1 - d / (a.reach * 2)), c);
      if (E.status) this.apply(o, E.status, E.dur ?? 3, c);
      if (a.look.fx === 'shock') this.knock(o, dx / (d || 1), dz / (d || 1), 3);
    });
  }
  private blast(a: AbilityDef, c: Creature, at: THREE.Vector3, R: number, mul: number) {
    const E = a.effect as { dmg: number; status?: Status; dur?: number; knock: number };
    this.host.world.near(at.x, at.z, R + 1, (o) => {
      if (o === c || o.dead) return;
      const dx = o.x - at.x, dz = o.z - at.z, d = Math.hypot(dx, dz);
      if (d > R + o.radius) return;
      // the herd is spared a stomp's knock (they feel it as the alarm), not a burst
      const kin = c.herd && o.herd === c.herd && a.id !== 'autothysis';
      const f = 1 - Math.min(1, d / (R + o.radius)) * 0.6;
      if (!kin && E.dmg > 0) this.host.world.damage(o, E.dmg * f * mul, c);
      if (!kin && E.status) this.apply(o, E.status, (E.dur ?? 2) * mul, c);
      if (!kin && E.knock) this.knock(o, dx / (d || 1), dz / (d || 1), E.knock * f);
      if (kin && o.faction === 'wild' && o.mind !== 'flee') { o.alarmT = 0.1 + Math.random() * 0.3; o.alarmBy = c.target; }
    });
  }
  /** a shove: away along (dx, dz), small bodies thrown off their feet */
  knock(o: Creature, dx: number, dz: number, force: number) {
    const k = force / Math.pow(Math.max(1, o.mass), 0.3);
    o.vx += dx * k * 2; o.vz += dz * k * 2;
    if (!o.canFly && o.mass < 80 && !this.tossed.some((t) => t.c === o)) this.tossed.push({ c: o, vy: Math.min(6, k * 1.4) });
    o.stunT = Math.max(o.stunT, 0.4);
  }
  /** a status on a creature (refreshes one already there) */
  apply(o: Creature, s: Status, dur: number, by: Creature | null) {
    const l = this.stat.get(o) ?? [];
    const e = l.find((x) => x.s === s);
    if (e) { e.dur = Math.max(e.dur, e.t + dur); e.by = by?.id ?? 0; } else l.push({ s, t: 0, dur, by: by?.id ?? 0, next: 0 });
    this.stat.set(o, l);
    const owned = !!o.order;
    switch (s) {
      case 'stunned': o.stunT = Math.max(o.stunT, dur); break;
      case 'poisoned': o.poison = Math.max(o.poison, dur); break;
      case 'bleeding': this.host.gore()?.wound(o, dur, 1.1); break;
      case 'glued': o.stunT = Math.max(o.stunT, dur * 0.5); break;
      case 'repelled': case 'burned': case 'oiled':
        if (by && !owned) { o.target = by.id; o.mind = 'flee'; o.fleeT = Math.max(o.fleeT, dur); o.path = null; o.plan = null; o.cdHunt = Math.max(o.cdHunt, 40); }
        break;
      case 'blinded': case 'dazzled': case 'confused': this.lose(o); break;
    }
  }
  /** it loses what it was after and blunders off */
  private lose(o: Creature) {
    if (o.order) return;
    if (HOSTILE.has(o.mind) || o.mind === 'flee') o.target = 0;
    const a = Math.random() * Math.PI * 2, R = this.host.world.region;
    o.goalX = Math.max(2, Math.min(R.N - 2, o.x + Math.cos(a) * 4)); o.goalZ = Math.max(2, Math.min(R.N - 2, o.z + Math.sin(a) * 4)); o.path = null;
    o.mind = 'wander';
  }
  private selfStart(c: Creature, s: SelfStatus, dur: number, col: number) {
    this.selfs = this.selfs.filter((x) => !(x.c === c && x.s === s));
    this.selfs.push({ c, s, t: 0, dur, col, tick: 0, ground: groundColour(this.host, c.x, c.z) });
  }

  // ------------------------------------------------------------------------------------------ self-detonation
  private detonate(a: AbilityDef, c: Creature, dir: THREE.Vector3) {
    // it swells: the gaster (here the glands along the flanks) tightens and goes yellow, it braces
    c.stunT = Math.max(c.stunT, 0.8);
    const s0 = c.shrink;
    for (let i = 0; i < 6; i++) this.after(i * 0.08, () => { if (c.dead) return; c.shrink = s0 * (1 + i * 0.03); c.fx.flash.value = 0.4 + i * 0.1; c.fx.flashCol.value.setHex(a.look.col); });
    this.after(0.5, () => {
      if (c.dead) return;
      c.shrink = s0;
      const H = this.host, W = H.world, fx = H.fx, at = centre(c, new THREE.Vector3()), sz = Math.max(0.5, Math.min(2.2, c.size));
      const E = a.effect as { knock: number };
      play('ab-burst', Math.max(0.6, sz), H.audible(c.x, c.z));
      // glue and blood out in every direction, globs that splat where they land
      fx.burst(at.x, at.y, at.z, 70, a.look.col, { speed: 5, up: 3.5, size: 3, life: 1.1, grav: 9 });
      fx.burst(at.x, at.y, at.z, 50, a.look.col2 ?? 0x9a1210, { speed: 4, up: 4, size: 3.2, life: 1, grav: 10 });
      fx.burst(at.x, at.y, at.z, 30, 0xfff0a0, { glow: true, speed: 3, up: 1.5, size: 2.4, life: 0.25, grav: 0 });
      for (let i = 0; i < 22; i++) {
        const t = Math.random() * Math.PI * 2, sp = rnd(2.5, 6);
        this.sprays.glob(at, new THREE.Vector3(Math.cos(t) * sp, rnd(2, 5), Math.sin(t) * sp), i % 3 ? a.look.col : (a.look.col2 ?? 0x9a1210), rnd(0.02, 0.045));
      }
      ring(H, at.x, W.region.heightAt(at.x, at.z), at.z, a.reach, 0xd8c890, 48, false, 4);
      dust(H, at.x, at.z, a.reach * 0.5, 28);
      const G = H.gore();
      G?.splat(c.x, c.z, 1.4 * sz, a.look.col2 ?? 0x9a1210, { cell: Math.floor(Math.random() * 4), grow: 0.5 });
      G?.splat(c.x + rnd(-0.5, 0.5), c.z + rnd(-0.5, 0.5), 1.8 * sz, a.look.col, { cell: Math.floor(Math.random() * 4), grow: 0.6 });
      H.physics()?.explode(at, a.reach * 1.5, 9);
      H.shake?.(0.12, 0.5);
      // the blast: everything round it, the herd included
      this.blast(a, c, at, a.reach, 1);
      void E;
      // the body: torn open, a husk left behind (harvestable), its last carbon in the pieces
      c.dieCause = 'self-detonation';
      if (G?.burstSelf) G.burstSelf(c, dir, 1);
      else if (G) {
        const n = 6 + Math.round(sz * 6);
        for (let i = 0; i < n; i++) G.gib(at.x, at.y, at.z, i % 4 === 0 ? 'skin' : i % 5 === 0 ? 'bone' : 'flesh', i % 4 === 0 ? c.sp.design.colors.base : i % 5 === 0 ? 0xe6dcc4 : 0xb04848, rnd(0.04, 0.09) * sz, { v: new THREE.Vector3(rnd(-4, 4), rnd(3, 6.5), rnd(-4, 4)), carbon: 0.5 });
        G.sever(c, dir, 'any'); G.sever(c, dir.clone().negate(), 'any');
      }
      W.kill(c, null);
      c.fx.dissolve.value = Math.max(c.fx.dissolve.value, 0.42);
      c.bio *= 0.55;
      const yields = { meat: Math.max(1, Math.round(c.mass * 0.02)), bone: Math.max(1, Math.round(c.mass * 0.008)), hide: 1, dna: 3, glands: 1 };
      H.emit?.('fauna-remnant', { id: c.id, sp: c.sp.design.beast ?? c.sp.name, x: c.x, z: c.z, yields });
    });
  }

  // ------------------------------------------------------------------------------------------ per frame
  update(dt: number) {
    const W = this.host.world, fx = this.host.fx, now = this.now;
    // timed steps
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.at <= now);
      this.timers = this.timers.filter((t) => t.at > now);
      for (const t of due) { try { t.fn(); } catch (e) { console.error('ability', e); } }
    }
    // statuses
    for (const [o, l] of this.stat) {
      if (o.dead) { this.stat.delete(o); continue; }
      for (const e of l) {
        e.t += dt;
        if (e.t >= e.next) {
          e.next = e.t + 0.6;
          switch (e.s) {
            case 'blinded': case 'dazzled': if (HOSTILE.has(o.mind)) this.lose(o); o.fx.flash.value = Math.max(o.fx.flash.value, 0.15); o.fx.flashCol.value.setHex(0x404040); break;
            case 'confused': if (Math.random() < 0.5) this.lose(o); break;
            case 'burned': W.damage(o, 1.2, null); fx.spray(o.x, o.y + o.sp.pheno.height * 0.7, o.z, 0, 1, 0, 2, 0xe8e8e0, { speed: 0.8, size: 3.5, life: 1, grav: -0.4, drag: 2 }); break;
            case 'bleeding': W.damage(o, 0.6, null); break;
            case 'glued': if (e.t < e.dur * 0.6) o.stunT = Math.max(o.stunT, 0.7); break;
            case 'oiled': o.vx *= 0.6; o.vz *= 0.6; o.fx.flash.value = Math.max(o.fx.flash.value, 0.2); o.fx.flashCol.value.setHex(0x8a6a20); break;
          }
        }
      }
      const keep = l.filter((e) => e.t < e.dur);
      if (keep.length) this.stat.set(o, keep); else this.stat.delete(o);
    }
    // clouds: what is inside keeps the status; the ink and spores hang and drift
    for (const k of this.clouds) {
      k.t += dt;
      if (Math.random() < dt * 6) cloud(this.host, k.x + rnd(-k.r, k.r) * 0.4, k.y, k.z + rnd(-k.r, k.r) * 0.4, k.r * 0.5, 3, k.s === 'confused' ? 0xd8c050 : 0x1a1620, k.s === 'confused' ? 0x8aa040 : 0x3a2e38);
      W.near(k.x, k.z, k.r, (o) => { if (o.id !== k.by && !o.dead) this.apply(o, k.s, k.dur, null); });
    }
    this.clouds = this.clouds.filter((k) => k.t < k.life);
    // self effects
    for (const s of this.selfs) {
      const c = s.c; s.t += dt; s.tick -= dt;
      if (c.dead) { s.t = s.dur; continue; }
      const fade = Math.min(1, s.t / 0.4, (s.dur - s.t) / 0.6);
      if (s.s === 'camouflaged') {
        // passing clouds of dark bands roll over the skin, then it takes the ground's colour and holds still
        if (s.t < 1.3) { c.fx.flashCol.value.setHex(Math.sin(s.t * 26) > 0 ? s.col : s.ground); c.fx.flash.value = 0.35 + 0.45 * Math.abs(Math.sin(s.t * 13)); }
        else { c.fx.flashCol.value.setHex(groundColour(this.host, c.x, c.z)); c.fx.flash.value = Math.max(c.fx.flash.value, 0.86 * fade); }
        if (c.mind !== 'flee' && c.mind !== 'attack') { c.vx *= 0.7; c.vz *= 0.7; }
        if (s.tick <= 0) {
          s.tick = 0.5;
          W.near(c.x, c.z, 30, (o) => { if (o !== c && !o.dead && o.target === c.id && HOSTILE.has(o.mind) && dist(o, c) > 2.2 && !o.order) this.lose(o); });
        }
      } else if (s.s === 'luring') {
        const h = socketPos(c, 'head', _a).add(_b.set(Math.sin(c.yaw) * c.size * 0.12, c.size * 0.08, Math.cos(c.yaw) * c.size * 0.12));
        const p = 0.5 + 0.5 * Math.sin(s.t * 4.2);
        if (Math.random() < dt * 30) fx.burst(h.x, h.y, h.z, 2, s.col, { glow: true, speed: 0.15, up: 0.15, size: 2 + p * 2.2, life: 0.35, grav: -0.2 });
        c.fx.flashCol.value.setHex(s.col); c.fx.flash.value = Math.max(c.fx.flash.value, (0.1 + p * 0.2) * fade);
        setGlow(c, (0.3 + p * 1.8) * fade);
        if (s.tick <= 0) {
          s.tick = 0.7;
          // small animals wander to the light; one that comes close is taken
          W.near(c.x, c.z, ABILITIES.glow_lure.reach, (o) => {
            if (o === c || o.dead || o.order || o.sp === c.sp || o.mass > c.mass * 0.7 || HOSTILE.has(o.mind) || o.mind === 'flee' || o.mind === 'sleep') return;
            const d = dist(o, c);
            if (d < c.radius + o.radius + 1.3) { c.mind = 'attack'; c.target = o.id; s.t = s.dur; return; }
            o.mind = 'wander'; o.goalX = c.x + Math.sin(c.yaw) * (c.radius + 0.6); o.goalZ = c.z + Math.cos(c.yaw) * (c.radius + 0.6); o.path = null;
          });
        }
        if (s.t >= s.dur) setGlow(c, null);
      }
    }
    this.selfs = this.selfs.filter((s) => s.t < s.dur);
    // decoys: the tail thrashes; whoever was fooled worries at it
    for (const d of this.decoys) { if (!d.done) wriggle(d, dt); if (d.t > d.life + 30 && !d.done) { d.done = true; const P = this.host.physics(); if (d.body && P && !d.body.removed) P.remove(d.body); else d.group.removeFromParent(); } }
    this.decoys = this.decoys.filter((d) => !d.done);
    for (const [o, d] of this.fooled) {
      if (o.dead || d.done || d.t > d.life) { this.fooled.delete(o); continue; }
      if (o.order) continue;
      o.target = 0; o.goalX = d.x; o.goalZ = d.z;
      const near = Math.hypot(o.x - d.x, o.z - d.z) < o.radius + 0.7;
      o.mind = near ? 'idle' : 'wander';
      if (near && o.atkAnim < 0 && Math.random() < dt * 1.5) { o.atkAnim = 0; o.yaw = Math.atan2(d.x - o.x, d.z - o.z); }
    }
    // tails grow back
    for (const r of this.regrow) if (now >= r.at && !r.c.dead) { r.c.anim.bones[r.bone]?.scale.setScalar(1); r.c.severed = r.c.severed.filter((b) => b !== r.bone); r.at = Infinity; }
    this.regrow = this.regrow.filter((r) => r.at !== Infinity && !r.c.dead);
    // thrown off their feet
    for (const t of this.tossed) {
      const c = t.c;
      t.vy -= 18 * dt; c.air = Math.max(0, c.air + t.vy * dt);
      if (c.air <= 0 && t.vy < 0) { c.air = 0; t.vy = 0; this.host.fx.burst(c.x, c.y + 0.05, c.z, 6, this.host.world.region.pal.soil, { speed: 1, up: 0.6, size: 3, life: 0.6, grav: 3 }); }
    }
    for (const t of this.tossed) if (t.c.dead) { t.c.air = 0; t.vy = 0; }
    this.tossed = this.tossed.filter((t) => t.vy !== 0);
    // projectiles and spray bodies
    this.quills.update(dt, (q, c) => {
      W.damage(c, q.dmg, q.by.dead ? null : q.by);
      this.apply(c, 'bleeding', 4, q.by);
      this.host.gore()?.hit(c, _e.copy(q.v).normalize(), q.dmg);
      play('ab-twig', 2, this.host.audible(c.x, c.z) * 0.4);
    });
    this.sprays.update(dt);
  }

  dispose() {
    this.quills.dispose(); this.sprays.dispose();
    for (const d of this.decoys) d.group.removeFromParent();
    this.decoys = []; this.selfs = []; this.clouds = []; this.stat.clear(); this.timers = [];
  }
}
