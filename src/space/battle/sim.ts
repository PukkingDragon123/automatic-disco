// MERIDIAN's ship battles (V9 section 3): a headless, deterministic 2D rigid-body sim on the battle plane (x, z),
// drawn by view.ts and driven by screen.ts, or run blind by autoResolve() (the starmap's AUTO-RESOLVE and the eval).
//
// Physics-flavoured: every ship is a body (mass, inertia, velocity, spin). Thrust and turning go through an inertial
// damper, so ships drift, overshoot and swing round. Every hit is an impulse at the impact point (slugs shove and spin
// a hull; a missile kicks it hard), ships that touch bounce and take ramming damage, and wrecks burst into debris
// chunks (real model parts: the loose x_* nodes torn off as the hull is beaten down, then generic chunks and cargo
// pods) that drift, spin and can be tractored in for salvage. Shields soak hits until they drop, then regenerate.
// Shells are bodies too: they fly at muzzle speed from the real turret positions (the GLB manifest's node table) and
// can be shot down (missiles); point-defence guns pick missiles off.
// AI: warships pick targets by distance and damage and hold a firing range while strafing round them; merchants flee
// to the far edge; ships under orders move, attack or retreat; idle ships hold an anchor and fire at what comes near.
import { glbInfo } from '../../models/glb';
import { CLASSES, WEAPONS, worth, type ClassId, type WeaponId, type GoodId } from '../fleet/data';

export type Side = 0 | 1;
export interface ShipSpec {
  id: string; cls: ClassId; name: string;
  /** current hull / shield (default full), missiles aboard */
  hull?: number; shield?: number; missiles?: number;
  cargo?: Partial<Record<GoodId, number>>;
}
export interface BattleSpec {
  seed: number; a: ShipSpec[]; b: ShipSpec[];
  /** pirates: a fight with the Red Thirteen; raid: the player jumps merchants (they flee) */
  kind: 'pirates' | 'raid';
  where?: string;
}
export type Order = { k: 'idle' } | { k: 'move'; x: number; z: number } | { k: 'attack'; t: number } | { k: 'retreat' };
export interface Gun { node: string; w: WeaponId; ox: number; oz: number; mz: number; aim: number; cd: number; tgt: number; msl: number; fired: number }
export interface BShip {
  i: number; id: string; name: string; cls: ClassId; side: Side;
  x: number; z: number; vx: number; vz: number; a: number; va: number;
  hull: number; maxHull: number; shield: number; maxShield: number; sinceHit: number;
  mass: number; I: number; r: number;
  guns: Gun[]; missiles: number; mcd: number; launcher: number; launchers: { ox: number; oz: number }[];
  order: Order; anchorX: number; anchorZ: number;
  ai: { t: number; target: number; orbit: number };
  alive: boolean; escaped: boolean; shed: number; thrust: number; flee: boolean;
  cargo: Partial<Record<GoodId, number>>;
  /** shield flash 0..1 and the last hit's angle (view), hull hit flash */
  sflash: number; sang: number; hflash: number;
  kills: number;
}
export interface Shot { x: number; z: number; px: number; pz: number; vx: number; vz: number; life: number; dmg: number; mass: number; side: Side; from: number; w: WeaponId; alive: boolean }
export interface Missile { id: number; x: number; z: number; vx: number; vz: number; a: number; life: number; side: Side; from: number; target: number; dmg: number; hp: number; alive: boolean }
export interface Debris {
  id: number; x: number; z: number; vx: number; vz: number; a: number; va: number; tilt: number; r: number; mass: number;
  kind: 'chunk' | 'part' | 'cargo'; cls: ClassId; node: string; chunk: number;
  loot: Partial<Record<GoodId, number>>; taken: boolean; tractor: number; age: number;
}
export type BEvent =
  | { k: 'fire'; s: number; g: number; x: number; z: number; a: number; w: WeaponId }
  | { k: 'launch'; s: number; m: number; x: number; z: number }
  | { k: 'hit'; s: number; x: number; z: number; dmg: number; shield: boolean; heavy: boolean; dx: number; dz: number }
  | { k: 'boom'; x: number; z: number; size: number; s: number }
  | { k: 'loose'; s: number; node: string; d: number }
  | { k: 'die'; s: number }
  | { k: 'escape'; s: number }
  | { k: 'intercept'; m: number; x: number; z: number }
  | { k: 'salvage'; d: number; s: number }
  | { k: 'ram'; a: number; b: number; x: number; z: number; v: number }
  | { k: 'shieldDown'; s: number };
export interface BattleResult {
  winner: Side | -1; reason: 'destroyed' | 'escaped' | 'retreat' | 'time'; t: number;
  ships: { id: string; side: Side; cls: ClassId; hull: number; shield: number; alive: boolean; escaped: boolean; missiles: number }[];
  kills: number; lost: number; escapedFoes: number;
  loot: { credits: number; goods: Partial<Record<GoodId, number>>; chunks: number };
}

export const ARENA = { w: 440, h: 270 };
const DT = 1 / 30;
/** impulse gain: slugs and missiles shove harder than their real momentum (the camera is 100 m up) */
const KICK = 12;
export const BOUNTY: Partial<Record<ClassId, number>> = { raider: 160, marauder: 420 };

function mulberry(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wrap = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** a node's model-space (x, z) from the manifest (0, 0 when the model is not built) */
function nodeXZ(model: string, node: string): [number, number] { const n = glbInfo(model)?.nodes[node]; return n ? [n.at[0], n.at[2]] : [0, 0]; }

export class Battle {
  readonly ships: BShip[] = [];
  readonly shots: Shot[] = [];
  readonly missiles: Missile[] = [];
  readonly debris: Debris[] = [];
  events: BEvent[] = [];
  t = 0;
  over: BattleResult | null = null;
  /** salvage hauled in by side 0 */
  readonly taken: Partial<Record<GoodId, number>> = {};
  takenN = 0;
  /** side 0 obeys the player (false: its AI fights too, as in auto-resolve) */
  manual = false;
  private rnd: () => number;
  private acc = 0;
  private nid = 1;
  private endT = 0;

  constructor(readonly spec: BattleSpec) {
    this.rnd = mulberry(spec.seed || 1);
    const place = (list: ShipSpec[], side: Side) => {
      list.forEach((s, k) => {
        const d = CLASSES[s.cls], n = list.length;
        const row = (k - (n - 1) / 2) * 62;
        const x = (side === 0 ? -1 : 1) * (ARENA.w * 0.55 + (k % 2) * 30), z = row + (this.rnd() - 0.5) * 18;
        const guns: Gun[] = d.guns.map((g) => { const [ox, oz] = nodeXZ(d.model, g.node), [, mz] = nodeXZ(d.model, g.node + '_muz'); return { node: g.node, w: g.w, ox, oz, mz: mz || oz + 3, aim: 0, cd: this.rnd(), tgt: -1, msl: -1, fired: 0 }; });
        const sh: BShip = {
          i: this.ships.length, id: s.id, name: s.name, cls: s.cls, side,
          x, z, vx: (side === 0 ? 1 : -1) * d.speed * 0.4, vz: 0, a: side === 0 ? Math.PI / 2 : -Math.PI / 2, va: 0,
          hull: Math.min(d.hull, s.hull ?? d.hull), maxHull: d.hull, shield: Math.min(d.shield, s.shield ?? d.shield), maxShield: d.shield, sinceHit: 9,
          mass: d.mass, I: d.mass * d.radius * d.radius * 0.4, r: d.radius,
          guns, missiles: Math.min(d.magazine, s.missiles ?? (side === 1 ? d.magazine : 0)), mcd: 2 + this.rnd() * 2, launcher: 0,
          launchers: d.launchers.map((l) => { const [ox, oz] = nodeXZ(d.model, l); return { ox, oz }; }),
          order: { k: 'idle' }, anchorX: x, anchorZ: z,
          ai: { t: this.rnd() * 0.4, target: -1, orbit: this.rnd() < 0.5 ? 1 : -1 },
          alive: true, escaped: false, shed: 0, thrust: 0, flee: side === 1 && spec.kind === 'raid',
          cargo: { ...(s.cargo ?? {}) }, sflash: 0, sang: 0, hflash: 0, kills: 0,
        };
        // a ship that starts beaten has already shed its parts
        const f = sh.hull / sh.maxHull; sh.shed = f < 0.33 ? 2 : f < 0.66 ? 1 : 0;
        this.ships.push(sh);
      });
    };
    place(spec.a, 0); place(spec.b, 1);
  }

  // ---------------------------------------------------------------- queries
  foes(s: BShip) { return this.ships.filter((q) => q.alive && !q.escaped && q.side !== s.side); }
  live(side: Side) { return this.ships.filter((q) => q.alive && !q.escaped && q.side === side); }
  /** remaining worth of a side (the strength bars) */
  worthOf(side: Side) { return this.live(side).reduce((t, q) => t + worth(q.cls, q.hull / q.maxHull, q.missiles), 0); }
  gunPos(s: BShip, g: Gun, out: { x: number; z: number }) { const c = Math.cos(s.a), si = Math.sin(s.a); out.x = s.x + g.ox * c + g.oz * si; out.z = s.z - g.ox * si + g.oz * c; return out; }

  // ---------------------------------------------------------------- orders (screen.ts)
  order(ids: number[], o: Order) {
    for (const i of ids) {
      const s = this.ships[i]; if (!s || !s.alive || s.side !== 0) continue;
      s.order = o;
      if (o.k === 'move') { s.anchorX = o.x; s.anchorZ = o.z; }
      if (o.k === 'attack') s.ai.target = o.t;
    }
  }

  // ---------------------------------------------------------------- the clock
  /** advance by dt seconds of battle time (fixed sub-steps) */
  update(dt: number) {
    this.acc += Math.min(dt, 0.25);
    while (this.acc >= DT) { this.acc -= DT; this.step(DT); }
  }
  step(dt: number) {
    this.t += dt;
    for (const s of this.ships) if (s.alive && !s.escaped) { this.think(s, dt); this.fly(s, dt); this.shoot(s, dt); }
    this.collide();
    this.moveShots(dt);
    this.moveMissiles(dt);
    this.moveDebris(dt);
    if (!this.over) this.checkEnd(dt);
  }

  // ---------------------------------------------------------------- AI
  private think(s: BShip, dt: number) {
    s.ai.t -= dt;
    if (s.ai.t > 0) return;
    s.ai.t = 0.4;
    const foes = this.foes(s);
    if (s.flee) { s.ai.target = this.nearest(s, foes, 9e9); return; }
    if (s.side === 0 && this.manual) {
      const o = s.order;
      if (o.k === 'attack') { const t = this.ships[o.t]; if (!t || !t.alive || t.escaped) s.order = { k: 'idle' }; else { s.ai.target = o.t; return; } }
      // idle / moving: shoot at what is near the anchor, chase no further than a leash
      s.ai.target = this.nearest(s, foes, 330);
      return;
    }
    // pick a target: close, already hurt, and not everyone on the same one
    let best = -1, bs = 1e9;
    for (const f of foes) {
      const d = Math.hypot(f.x - s.x, f.z - s.z), piled = this.ships.filter((q) => q.alive && q.side === s.side && q.ai.target === f.i && q !== s).length;
      const score = d + (f.hull / f.maxHull) * 180 + piled * 60 + (f.flee ? -40 : 0);
      if (score < bs) { bs = score; best = f.i; }
    }
    s.ai.target = best;
    if (this.rnd() < 0.08) s.ai.orbit = -s.ai.orbit;
  }
  private nearest(s: BShip, list: BShip[], within: number) { let b = -1, bd = within; for (const f of list) { const d = Math.hypot(f.x - s.x, f.z - s.z); if (d < bd) { bd = d; b = f.i; } } return b; }
  private range(s: BShip) { let r = 0; for (const g of s.guns) r = Math.max(r, WEAPONS[g.w].range); return r || 200; }

  /** where the ship wants to be, and how fast */
  private goal(s: BShip): { x: number; z: number; stop: boolean } {
    if (s.flee) {
      // run for the far edge, jinking
      const dir = s.side === 1 ? 1 : -1;
      return { x: dir * (ARENA.w + 120), z: s.z + Math.sin(this.t * 0.6 + s.i) * 60, stop: false };
    }
    const o = s.order;
    if (s.side === 0 && this.manual) {
      if (o.k === 'retreat') return { x: -ARENA.w - 140, z: s.z, stop: false };
      if (o.k === 'move') {
        if (Math.hypot(o.x - s.x, o.z - s.z) < s.r + 6 && Math.hypot(s.vx, s.vz) < 6) s.order = { k: 'idle' };
        return { x: o.x, z: o.z, stop: true };
      }
      if (o.k === 'idle') {
        // hold the anchor; drift back to it when pushed off
        const t = this.ships[s.ai.target];
        if (t && Math.hypot(t.x - s.anchorX, t.z - s.anchorZ) < 220) return this.engage(s, t);
        return { x: s.anchorX, z: s.anchorZ, stop: true };
      }
    }
    const t = this.ships[s.ai.target];
    if (!t || !t.alive) return { x: s.x + Math.sin(s.a) * 40, z: s.z + Math.cos(s.a) * 40, stop: true };
    return this.engage(s, t);
  }
  private engage(s: BShip, t: BShip) {
    const want = this.range(s) * 0.62 + t.r;
    const ang = Math.atan2(s.x - t.x, s.z - t.z) + s.ai.orbit * 0.55;
    return { x: t.x + Math.sin(ang) * want, z: t.z + Math.cos(ang) * want, stop: false };
  }

  // ---------------------------------------------------------------- flight
  private fly(s: BShip, dt: number) {
    const d = CLASSES[s.cls], g = this.goal(s);
    let dx = g.x - s.x, dz = g.z - s.z;
    const dist = Math.hypot(dx, dz);
    // heading: toward the goal; when close and holding, turn to face the target (guns are turreted, but the bow armour)
    let want = Math.atan2(dx, dz);
    const t = this.ships[s.ai.target];
    if (dist < 25 && t && t.alive) want = Math.atan2(t.x - s.x, t.z - s.z);
    const err = wrap(want - s.a);
    const wTarget = clamp(err * 2.2, -d.turn, d.turn);
    s.va += clamp(wTarget - s.va, -d.turn * 2.5 * dt, d.turn * 2.5 * dt);
    s.va *= Math.exp(-0.6 * dt);
    s.a = wrap(s.a + s.va * dt);
    // thrust along the bow when roughly aligned; reverse thrusters to stop on a point
    const fx = Math.sin(s.a), fz = Math.cos(s.a);
    const vf = s.vx * fx + s.vz * fz;
    const brake = g.stop ? Math.sqrt(2 * d.thrust * 0.5 * Math.max(0, dist - 4)) : d.speed;
    let thr = 0;
    if (dist > 3) {
      const align = Math.cos(err);
      if (vf > brake + 2) thr = -0.5;
      else if (align > 0.3) thr = Math.min(1, (brake - vf) / 6) * align;
    } else thr = vf > 1 ? -0.5 : 0;
    // a ship that has lost half its hull limps
    const limp = 0.55 + 0.45 * Math.min(1, s.hull / s.maxHull * 1.6);
    thr = clamp(thr, -0.5, 1) * limp;
    s.thrust = thr;
    s.vx += fx * thr * d.thrust * dt; s.vz += fz * thr * d.thrust * dt;
    // the inertial damper kills sideslip slowly; a soft cap on speed
    const lat = s.vx * fz - s.vz * fx, kl = 1 - Math.exp(-0.9 * dt);
    s.vx -= fz * lat * kl; s.vz += fx * lat * kl;
    const sp = Math.hypot(s.vx, s.vz), cap = d.speed * 1.15;
    if (sp > cap) { const k = 1 - (sp - cap) / sp * Math.min(1, 2 * dt); s.vx *= k; s.vz *= k; }
    s.x += s.vx * dt; s.z += s.vz * dt;
    // the edge: warships turn back in; fleeing ships and retreaters jump out past it
    const out = Math.abs(s.x) > ARENA.w + 40 || Math.abs(s.z) > ARENA.h + 40;
    if (out && (s.flee || (s.side === 0 && s.order.k === 'retreat'))) { s.escaped = true; this.events.push({ k: 'escape', s: s.i }); return; }
    if (Math.abs(s.x) > ARENA.w) s.vx -= Math.sign(s.x) * 14 * dt;
    if (Math.abs(s.z) > ARENA.h) s.vz -= Math.sign(s.z) * 14 * dt;
    // shields come back after a quiet spell
    s.sinceHit += dt;
    if (s.sinceHit > 4 && s.shield < s.maxShield) s.shield = Math.min(s.maxShield, s.shield + d.regen * dt);
    s.sflash = Math.max(0, s.sflash - dt * 2.5); s.hflash = Math.max(0, s.hflash - dt * 4);
  }

  // ---------------------------------------------------------------- weapons
  private P = { x: 0, z: 0 };
  private shoot(s: BShip, dt: number) {
    const foes = this.foes(s);
    for (let gi = 0; gi < s.guns.length; gi++) {
      const g = s.guns[gi], W = WEAPONS[g.w], p = this.gunPos(s, g, this.P);
      g.cd -= dt;
      // point defence first: a missile closing on us or a friend
      let tx = 0, tz = 0, tvx = 0, tvz = 0, have = false, isM = -1;
      const pdR = g.w === 'pd_gun' ? 200 : g.w === 'autocannon' ? 130 : 0;
      if (pdR) {
        let bd = pdR;
        for (const m of this.missiles) {
          if (!m.alive || m.side === s.side) continue;
          const d = Math.hypot(m.x - p.x, m.z - p.z);
          if (d < bd) { bd = d; tx = m.x; tz = m.z; tvx = m.vx; tvz = m.vz; have = true; isM = m.id; }
        }
      }
      if (!have) {
        let t = this.ships[s.ai.target];
        if (!t || !t.alive || t.escaped || Math.hypot(t.x - p.x, t.z - p.z) > W.range) { const n = this.nearest(s, foes, W.range); t = this.ships[n]; }
        if (t && t.alive && !t.escaped) { tx = t.x; tz = t.z; tvx = t.vx; tvz = t.vz; have = true; g.tgt = t.i; }
      }
      g.msl = isM;
      // slew the turret toward the lead point
      let want = 0;
      if (have) {
        const d = Math.hypot(tx - p.x, tz - p.z), lt = d / W.speed;
        const lx = tx + (tvx - s.vx) * lt, lz = tz + (tvz - s.vz) * lt;
        want = wrap(Math.atan2(lx - p.x, lz - p.z) - s.a);
      }
      const e = wrap(want - g.aim);
      g.aim = wrap(g.aim + clamp(e, -W.slew * dt, W.slew * dt));
      if (!have || g.cd > 0 || Math.abs(e) > 0.08) continue;
      const d = Math.hypot(tx - p.x, tz - p.z); if (d > W.range) continue;
      g.cd = 1 / W.rof * (0.85 + this.rnd() * 0.3);
      g.fired++;
      const ang = s.a + g.aim + (this.rnd() - 0.5) * 2 * W.spread;
      const ml = g.mz - g.oz, mx = p.x + Math.sin(s.a + g.aim) * ml, mz = p.z + Math.cos(s.a + g.aim) * ml;
      this.shots.push({ x: mx, z: mz, px: mx, pz: mz, vx: s.vx + Math.sin(ang) * W.speed, vz: s.vz + Math.cos(ang) * W.speed, life: W.range / W.speed * 1.15, dmg: W.dmg, mass: W.mass, side: s.side, from: s.i, w: g.w, alive: true });
      this.events.push({ k: 'fire', s: s.i, g: gi, x: mx, z: mz, a: ang, w: g.w });
      // recoil: a heavy slug nudges its own hull
      if (W.mass > 30) { s.vx -= Math.sin(ang) * W.mass * W.speed / 1000 * KICK * 0.15 / s.mass; s.vz -= Math.cos(ang) * W.mass * W.speed / 1000 * KICK * 0.15 / s.mass; }
    }
    // missiles: a salvo from each launcher at the target when it is in reach
    s.mcd -= dt;
    if (s.missiles > 0 && s.launchers.length && s.mcd <= 0) {
      const t = this.ships[s.ai.target];
      if (t && t.alive && !t.escaped && Math.hypot(t.x - s.x, t.z - s.z) < WEAPONS.missile.range && !(s.side === 0 && this.manual && !this.salvo)) {
        const L = s.launchers[s.launcher++ % s.launchers.length], c = Math.cos(s.a), si = Math.sin(s.a);
        const x = s.x + L.ox * c + L.oz * si, z = s.z - L.ox * si + L.oz * c, side = (s.launcher % 2 ? 1 : -1);
        const m: Missile = { id: this.nid++, x, z, vx: s.vx + Math.sin(s.a) * 25 + Math.cos(s.a) * side * 12, vz: s.vz + Math.cos(s.a) * 25 - Math.sin(s.a) * side * 12, a: s.a, life: 6.5, side: s.side, from: s.i, target: t.i, dmg: WEAPONS.missile.dmg, hp: 6, alive: true };
        this.missiles.push(m);
        s.missiles--;
        s.mcd = s.launcher % s.launchers.length === 0 ? 4.5 + this.rnd() : 0.35;
        this.events.push({ k: 'launch', s: s.i, m: m.id, x, z });
      } else s.mcd = 0.5;
    }
  }
  /** side 0 fires missiles only while the player has the salvo switch on (manual battles) */
  salvo = true;

  private moveShots(dt: number) {
    for (const b of this.shots) {
      if (!b.alive) continue;
      b.px = b.x; b.pz = b.z; b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
      if (b.life <= 0) { b.alive = false; continue; }
      // missiles in the way
      for (const m of this.missiles) {
        if (!m.alive || m.side === b.side) continue;
        if (segCircle(b.px, b.pz, b.x, b.z, m.x, m.z, 2.4)) { b.alive = false; m.hp -= b.dmg; if (m.hp <= 0) { m.alive = false; this.events.push({ k: 'intercept', m: m.id, x: m.x, z: m.z }); } break; }
      }
      if (!b.alive) continue;
      for (const s of this.ships) {
        if (!s.alive || s.escaped || s.side === b.side) continue;
        if (!segCircle(b.px, b.pz, b.x, b.z, s.x, s.z, s.r * 0.8)) continue;
        b.alive = false;
        const sp = Math.hypot(b.vx, b.vz), dx = b.vx / sp, dz = b.vz / sp;
        // the impact point: where the shell's path meets the hull circle
        const hx = s.x - dx * s.r * 0.6 + (b.x - s.x) * 0.3, hz = s.z - dz * s.r * 0.6 + (b.z - s.z) * 0.3;
        this.damage(s, b.dmg, b.mass * sp / 1000, dx, dz, hx, hz, b.from, b.mass > 30);
        break;
      }
    }
    let w = 0; for (const b of this.shots) if (b.alive) this.shots[w++] = b; this.shots.length = w;
  }
  private moveMissiles(dt: number) {
    for (const m of this.missiles) {
      if (!m.alive) continue;
      m.life -= dt;
      const t = this.ships[m.target];
      if (!t || !t.alive || t.escaped) { const n = this.nearestFoeOf(m); if (n >= 0) m.target = n; }
      const tt = this.ships[m.target];
      if (tt && tt.alive) {
        const d = Math.hypot(tt.x - m.x, tt.z - m.z), lt = Math.min(2, d / 150);
        const want = Math.atan2(tt.x + tt.vx * lt - m.x, tt.z + tt.vz * lt - m.z);
        m.a = wrap(m.a + clamp(wrap(want - m.a), -2.6 * dt, 2.6 * dt));
        if (d < tt.r * 0.85 + 2) { this.detonate(m, tt); continue; }
      }
      const sp = Math.hypot(m.vx, m.vz), acc = sp < WEAPONS.missile.speed ? 130 : 0;
      m.vx += Math.sin(m.a) * acc * dt; m.vz += Math.cos(m.a) * acc * dt;
      // fins bite: the velocity swings round to the nose
      const k = 1 - Math.exp(-3 * dt), s2 = Math.hypot(m.vx, m.vz);
      m.vx += (Math.sin(m.a) * s2 - m.vx) * k; m.vz += (Math.cos(m.a) * s2 - m.vz) * k;
      m.x += m.vx * dt; m.z += m.vz * dt;
      if (m.life <= 0) { m.alive = false; this.events.push({ k: 'boom', x: m.x, z: m.z, size: 0.6, s: -1 }); }
    }
    let w = 0; for (const m of this.missiles) if (m.alive) this.missiles[w++] = m; this.missiles.length = w;
  }
  private nearestFoeOf(m: Missile) { let b = -1, bd = 600; for (const s of this.ships) { if (!s.alive || s.escaped || s.side === m.side) continue; const d = Math.hypot(s.x - m.x, s.z - m.z); if (d < bd) { bd = d; b = s.i; } } return b; }
  private detonate(m: Missile, s: BShip) {
    m.alive = false;
    const sp = Math.hypot(m.vx, m.vz) || 1, dx = m.vx / sp, dz = m.vz / sp;
    this.events.push({ k: 'boom', x: m.x, z: m.z, size: 1, s: s.i });
    this.damage(s, m.dmg, 40, dx, dz, m.x, m.z, m.from, true, true);
  }

  /** a hit: shields first (a missile's blast half-passes them), then armour and hull; the impulse shoves and spins */
  private damage(s: BShip, dmg: number, J: number, dx: number, dz: number, hx: number, hz: number, from: number, heavy: boolean, blast = false) {
    let toHull = dmg, shielded = false;
    if (s.shield > 0) {
      const soak = blast ? dmg * 0.5 : dmg;
      const took = Math.min(s.shield, soak);
      s.shield -= took; toHull = dmg - took; shielded = took > 0;
      J *= shielded && !blast ? 0.3 : 0.7;
      s.sflash = 1; s.sang = Math.atan2(hx - s.x, hz - s.z);
      if (s.shield <= 0.01) { s.shield = 0; this.events.push({ k: 'shieldDown', s: s.i }); }
    }
    const before = s.hull / s.maxHull;
    if (toHull > 0) { s.hull -= toHull * (1 - CLASSES[s.cls].armor); s.hflash = 1; }
    s.sinceHit = 0;
    // momentum: J (t m/s) along the shell's path at the impact point
    const jx = dx * J * KICK, jz = dz * J * KICK;
    s.vx += jx / s.mass; s.vz += jz / s.mass;
    const rx = hx - s.x, rz = hz - s.z;
    s.va += (rz * jx - rx * jz) / s.I * 0.6;
    this.events.push({ k: 'hit', s: s.i, x: hx, z: hz, dmg, shield: shielded && toHull <= 0, heavy, dx, dz });
    // damage states: loose parts tear off at two thirds and a third
    const after = s.hull / s.maxHull, loose = CLASSES[s.cls].loose;
    for (const th of [0.66, 0.33, 0.15]) {
      if (before > th && after <= th && s.shed < loose.length) {
        const node = loose[s.shed++];
        const d = this.addDebris(s, 'part', node, 0, 1 + this.rnd() * 0.5);
        d.vx += dx * 6 + (this.rnd() - 0.5) * 8; d.vz += dz * 6 + (this.rnd() - 0.5) * 8; d.va = (this.rnd() - 0.5) * 2.4;
        d.loot = { salvage: 2 + Math.floor(this.rnd() * 3) };
        this.events.push({ k: 'loose', s: s.i, node, d: d.id });
      }
    }
    if (s.hull <= 0 && s.alive) this.kill(s, from);
  }
  private kill(s: BShip, by: number) {
    s.alive = false; s.hull = 0; s.shield = 0;
    const k = this.ships[by]; if (k) k.kills++;
    this.events.push({ k: 'die', s: s.i });
    this.events.push({ k: 'boom', x: s.x, z: s.z, size: 1.6 + CLASSES[s.cls].mass / 1200, s: s.i });
    const d = CLASSES[s.cls];
    // what was still bolted on, generic chunks, and the cargo pods that survive
    while (s.shed < d.loose.length) { const dd = this.addDebris(s, 'part', d.loose[s.shed++], 0, 1.2); dd.loot = { salvage: 2 + Math.floor(this.rnd() * 3) }; this.kick(dd, 14); }
    const n = 4 + Math.round(d.mass / 400);
    for (let i = 0; i < n; i++) {
      const dd = this.addDebris(s, 'chunk', '', Math.floor(this.rnd() * 6), 1.4 + this.rnd() * 1.4);
      dd.loot = { salvage: 1 + Math.floor(this.rnd() * 3) };
      if (this.rnd() < 0.3) dd.loot.parts = 1;
      this.kick(dd, 22);
    }
    const goods = Object.entries(s.cargo).filter(([, v]) => (v ?? 0) > 0) as [GoodId, number][];
    for (let i = 0; i < Math.min(3, goods.length); i++) {
      const [g, v] = goods[i], keep = Math.round(v * (0.45 + this.rnd() * 0.25));
      if (keep <= 0) continue;
      const dd = this.addDebris(s, 'cargo', '', 3, 1.6);
      dd.loot = { [g]: keep };
      this.kick(dd, 10);
    }
    if (s.side === 1 && s.missiles > 0 && this.rnd() < 0.6) { const dd = this.addDebris(s, 'cargo', '', 3, 1.4); dd.loot = { missiles: Math.ceil(s.missiles / 2) }; this.kick(dd, 10); }
  }
  private kick(d: Debris, v: number) { const a = this.rnd() * Math.PI * 2, k = v * (0.4 + this.rnd() * 0.6); d.vx += Math.sin(a) * k; d.vz += Math.cos(a) * k; d.va = (this.rnd() - 0.5) * 3; }
  private addDebris(s: BShip, kind: Debris['kind'], node: string, chunk: number, scale: number): Debris {
    const d: Debris = { id: this.nid++, x: s.x, z: s.z, vx: s.vx, vz: s.vz, a: s.a, va: 0, tilt: (this.rnd() - 0.5) * 1.2, r: 2.4 * scale, mass: 6 * scale, kind, cls: s.cls, node, chunk, loot: {}, taken: false, tractor: -1, age: 0 };
    if (kind === 'part') {
      // start where the part sat on the hull
      const [ox, oz] = nodeXZ(CLASSES[s.cls].model, node), c = Math.cos(s.a), si = Math.sin(s.a);
      d.x = s.x + ox * c + oz * si; d.z = s.z - ox * si + oz * c; d.r = 3.5; d.mass = 12;
    } else { d.x += (this.rnd() - 0.5) * s.r; d.z += (this.rnd() - 0.5) * s.r; }
    this.debris.push(d);
    return d;
  }

  // ---------------------------------------------------------------- contacts
  private collide() {
    const S = this.ships;
    for (let i = 0; i < S.length; i++) {
      const a = S[i]; if (!a.alive || a.escaped) continue;
      for (let j = i + 1; j < S.length; j++) {
        const b = S[j]; if (!b.alive || b.escaped) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = (a.r + b.r) * 0.82;
        if (d >= min || d < 1e-3) continue;
        const nx = dx / d, nz = dz / d, over = min - d, im = 1 / a.mass + 1 / b.mass;
        a.x -= nx * over * (1 / a.mass) / im; a.z -= nz * over * (1 / a.mass) / im;
        b.x += nx * over * (1 / b.mass) / im; b.z += nz * over * (1 / b.mass) / im;
        const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (vn >= 0) continue;
        const jn = -(1.3) * vn / im;
        a.vx -= nx * jn / a.mass; a.vz -= nz * jn / a.mass; b.vx += nx * jn / b.mass; b.vz += nz * jn / b.mass;
        a.va += (this.rnd() - 0.5) * Math.abs(vn) * 0.04; b.va += (this.rnd() - 0.5) * Math.abs(vn) * 0.04;
        if (-vn > 5 && a.side !== b.side) {
          const hx = a.x + nx * a.r, hz = a.z + nz * a.r;
          this.events.push({ k: 'ram', a: a.i, b: b.i, x: hx, z: hz, v: -vn });
          this.damage(a, -vn * b.mass / 900, 0, nx, nz, hx, hz, b.i, true);
          this.damage(b, -vn * a.mass / 900, 0, -nx, -nz, hx, hz, a.i, true);
        }
      }
    }
  }
  private moveDebris(dt: number) {
    const salvaging = this.live(0);
    const quiet = this.live(1).length === 0;
    for (const d of this.debris) {
      if (d.taken) continue;
      d.age += dt;
      // the tractor: an idle player ship nearby reels a chunk in (any ship once the field is quiet)
      if (d.tractor >= 0) { const s = this.ships[d.tractor]; if (!s || !s.alive || s.escaped || (!quiet && s.order.k !== 'idle')) d.tractor = -1; }
      if (d.tractor < 0 && d.age > 1.2) {
        let bd = quiet ? 140 : 70;
        for (const s of salvaging) {
          if (!quiet && (s.order.k !== 'idle' || (this.manual && this.foes(s).some((f) => Math.hypot(f.x - s.x, f.z - s.z) < 180)))) continue;
          const dd = Math.hypot(s.x - d.x, s.z - d.z); if (dd < bd) { bd = dd; d.tractor = s.i; }
        }
      }
      if (d.tractor >= 0) {
        const s = this.ships[d.tractor], dx = s.x - d.x, dz = s.z - d.z, dd = Math.hypot(dx, dz) || 1;
        const want = Math.min(26, dd * 0.6);
        d.vx += (dx / dd * want - d.vx) * Math.min(1, 1.6 * dt); d.vz += (dz / dd * want - d.vz) * Math.min(1, 1.6 * dt);
        if (dd < s.r * 0.7 + d.r) { d.taken = true; this.takeLoot(d); this.events.push({ k: 'salvage', d: d.id, s: s.i }); continue; }
      } else { const k = Math.exp(-0.04 * dt); d.vx *= k; d.vz *= k; }
      d.x += d.vx * dt; d.z += d.vz * dt; d.a += d.va * dt; d.va *= Math.exp(-0.05 * dt);
      // chunks bounce off hulls
      for (const s of this.ships) {
        if (!s.alive || s.escaped || d.tractor === s.i) continue;
        const dx = d.x - s.x, dz = d.z - s.z, dd = Math.hypot(dx, dz), min = s.r * 0.8 + d.r * 0.6;
        if (dd >= min || dd < 1e-3) continue;
        const nx = dx / dd, nz = dz / dd; d.x = s.x + nx * min; d.z = s.z + nz * min;
        const vn = (d.vx - s.vx) * nx + (d.vz - s.vz) * nz;
        if (vn < 0) { d.vx -= nx * vn * 1.5; d.vz -= nz * vn * 1.5; d.va += vn * 0.05; s.vx += nx * vn * d.mass / s.mass; s.vz += nz * vn * d.mass / s.mass; }
      }
    }
  }
  private takeLoot(d: Debris) { for (const [k, v] of Object.entries(d.loot)) this.taken[k as GoodId] = (this.taken[k as GoodId] ?? 0) + (v ?? 0); this.takenN++; }
  /** CLAIM: everything still drifting is hauled in (the victory screen) */
  sweep() { for (const d of this.debris) if (!d.taken) { d.taken = true; this.takeLoot(d); } }

  // ---------------------------------------------------------------- the end
  private checkEnd(dt: number) {
    const a = this.live(0).length, b = this.live(1).length;
    let winner: Side | -1 | null = null, reason: BattleResult['reason'] = 'destroyed';
    if (b === 0) { winner = 0; reason = this.ships.some((s) => s.side === 1 && s.escaped) ? 'escaped' : 'destroyed'; }
    else if (a === 0) { winner = 1; reason = this.ships.some((s) => s.side === 0 && s.escaped) ? 'retreat' : 'destroyed'; }
    else if (this.t > 360) { winner = this.worthOf(0) >= this.worthOf(1) * 1.2 ? 0 : -1; reason = 'time'; }
    if (winner === null) { this.endT = 0; return; }
    // a beat for the last explosion before the result
    this.endT += dt;
    if (this.endT < 1.2) return;
    this.over = this.result(winner, reason);
  }
  result(winner: Side | -1, reason: BattleResult['reason']): BattleResult {
    const goods: Partial<Record<GoodId, number>> = { ...this.taken };
    let credits = 0, kills = 0, lost = 0, escapedFoes = 0;
    for (const s of this.ships) {
      if (s.side === 1 && !s.alive) { kills++; credits += BOUNTY[s.cls] ?? 0; }
      if (s.side === 1 && s.escaped) escapedFoes++;
      if (s.side === 0 && !s.alive) lost++;
    }
    if (winner !== 0) credits = 0;
    return {
      winner, reason, t: this.t,
      ships: this.ships.map((s) => ({ id: s.id, side: s.side, cls: s.cls, hull: Math.max(0, Math.round(s.hull)), shield: Math.round(s.shield), alive: s.alive, escaped: s.escaped, missiles: s.missiles })),
      kills, lost, escapedFoes, loot: { credits, goods, chunks: this.takenN },
    };
  }
  /** the result with the field swept (what the victory panel's CLAIM pays out) */
  claim(): BattleResult { if (this.over?.winner === 0) this.sweep(); return this.result(this.over?.winner ?? -1, this.over?.reason ?? 'time'); }
}

function segCircle(x0: number, z0: number, x1: number, z1: number, cx: number, cz: number, r: number) {
  const dx = x1 - x0, dz = z1 - z0, L = dx * dx + dz * dz;
  let t = L > 0 ? ((cx - x0) * dx + (cz - z0) * dz) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = x0 + dx * t - cx, pz = z0 + dz * t - cz;
  return px * px + pz * pz < r * r;
}

/** fight it out blind (the AUTO-RESOLVE key, the eval): both sides on AI, debris swept for the winner */
export function autoResolve(spec: BattleSpec, maxT = 360): BattleResult {
  const b = new Battle(spec);
  b.manual = false;
  while (!b.over && b.t < maxT + 5) { b.step(1 / 20); b.events.length = 0; }
  return b.over ? b.claim() : b.result(-1, 'time');
}
/** the fighting worth of a list of ships (the contact panel's odds) */
export function sideWorth(list: ShipSpec[]) { return list.reduce((t, s) => t + worth(s.cls, (s.hull ?? CLASSES[s.cls].hull) / CLASSES[s.cls].hull, s.missiles ?? 0), 0); }
