// BIRDS in the world (fauna): flocks that live by their species' habits. Each flock rests on a perch (tree crowns,
// rock tops, the ground, the shore), forages (songbirds hop and peck in the grass, waders stride and stab in the
// shallows, ravens gather where something died), travels between spots in a loose flock (separation, alignment,
// a cruising height over the ground, flapping and gliding by species: bounding finches, soaring kites on thermals,
// gliding gulls and albatrosses, swallows sweeping low), lands into its own slots and folds its wings, flushes when
// something comes too near (the whole flock takes off together), roosts at night (owls hunt then), calls with
// recorded calls and, by day on the ground, a male displays to a female with his species' courtship display.
//
//   new Avian(host); avian.populate(biome) | avian.addFlock(id, x, z, state?); avian.update(dt)
//   avian.flocks, avian.birds(), avian.capture(bird) -> Specimen (removes it; emits 'fauna-specimen'; invert/splice.ts
//   vialsOf(specimen) gives its genes as gene-lab vials)
//   avian.flush(flock), avian.display(bird), avian.dispose()
import * as THREE from 'three';
import type { FaunaHost } from '../abilities/host';
import type { BiomeKey } from '../../world/region';
import { BIRDS, birdsFor, type BirdSpecies } from './species';
import { BIRD_MODELS } from './birds.gen';
import { loadBird, makeBirdMesh, poseBird, restPose, type BirdMesh, type BirdPose } from './model';
import { play } from '../abilities/sounds';
import { daylight } from '../../game/daylight';
import { moveTime, type Move } from '../courtship/defs';
import { specimenOf, type Specimen } from '../invert/splice';

export type BirdState = 'perch' | 'ground' | 'fly' | 'land';
export type FlockMode = 'rest' | 'forage' | 'travel' | 'soar';
export interface Bird {
  id: number; sp: BirdSpecies; flock: Flock; m: BirdMesh | null; male: boolean;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  yaw: number; pitch: number; roll: number;
  state: BirdState;
  /** where it sits or walks to (slot), and the surface height under it */
  sx: number; sy: number; sz: number; gy: number;
  pose: BirdPose;
  /** timers: flap burst / glide, peck, look, call, preen, hop, a wait before taking off */
  ph: number; glideT: number; gliding: boolean; peckT: number; lookT: number; lookTo: number; preenT: number; hop: number; hopT: number; waitT: number;
  billT: number; alt: number;
  /** a courtship display under way */
  disp: { i: number; t: number; to: Bird } | null;
  dead?: boolean;
}
export interface Flock {
  id: number; sp: BirdSpecies; birds: Bird[]; mode: FlockMode; t: number; dur: number;
  /** the flock's spot: centre, kind, a radius to forage in, perch slots */
  cx: number; cz: number; spot: 'tree' | 'rock' | 'ground' | 'shore' | 'water'; r: number;
  /** soaring: the circle's centre, radius, height and phase */
  soar: { x: number; z: number; r: number; h: number; a: number; dir: number };
  callT: number; threatT: number; home: { x: number; z: number };
}
export type { Specimen };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;
const angDiff = (a: number, b: number) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export class Avian {
  flocks: Flock[] = [];
  readonly group = new THREE.Group();
  private nid = 1;
  private sizeOf = new Map<string, number>();
  log: string[] = [];
  /** displays are more frequent in the breeding season (set by the fauna system from the ecosystem's calendar) */
  season = 1;
  constructor(readonly host: FaunaHost) {
    this.group.name = 'fauna-birds';
    host.world.scene.add(this.group);
  }
  birds(): Bird[] { return this.flocks.flatMap((f) => f.birds); }
  private R() { return this.host.world.region; }
  private ground(x: number, z: number) { const R = this.R(); return R.isWater(x, z) ? Math.max(R.water, R.riverAt(x, z)) : R.heightAt(x, z); }
  private size(sp: BirdSpecies) { let s = this.sizeOf.get(sp.id); if (s === undefined) { const r = BIRD_MODELS[sp.id]; s = r ? Math.max(r.length, r.height) : 0.3; this.sizeOf.set(sp.id, s); } return s; }

  // ---------------------------------------------------------------------------------------------------- spawning
  /** the biome's birds: a flock or two of each species, spread over the region */
  populate(biome: BiomeKey, n = 8) {
    const list = birdsFor(biome);
    if (!list.length) return;
    const R = this.R();
    for (let i = 0; i < n; i++) {
      const sp = list[i % list.length];
      for (let k = 0; k < 30; k++) {
        const x = rnd(12, R.N - 12), z = rnd(12, R.N - 12);
        const sea = sp.habit === 'sea' || sp.habit === 'wader';
        if (!sea && R.isWater(x, z)) continue;
        if (sea && !this.nearWater(x, z, 14)) continue;
        if (this.flocks.some((f) => Math.hypot(f.cx - x, f.cz - z) < 18)) continue;
        this.addFlock(sp.id, x, z);
        break;
      }
    }
  }
  addFlock(id: string, x: number, z: number, mode?: FlockMode, n?: number): Flock | null {
    const sp = BIRDS[id];
    if (!sp) return null;
    void loadBird(id);
    const f: Flock = { id: this.nid++, sp, birds: [], mode: 'rest', t: 0, dur: rnd(15, 40), cx: x, cz: z, spot: 'ground', r: 3,
      soar: { x, z, r: 14, h: 20, a: 0, dir: Math.random() < 0.5 ? 1 : -1 }, callT: rnd(1, sp.call.every), threatT: 0, home: { x, z } };
    const count = n ?? Math.round(rnd(sp.flock[0], sp.flock[1]));
    for (let i = 0; i < count; i++) {
      const b: Bird = { id: this.nid++, sp, flock: f, m: null, male: i % 2 === 0, x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: rnd(0, TAU), pitch: 0, roll: 0, state: 'ground',
        sx: x, sy: 0, sz: z, gy: 0, pose: restPose(), ph: rnd(0, TAU), glideT: rnd(0, 2), gliding: false, peckT: rnd(0.5, 3), lookT: rnd(0, 2), lookTo: 0, preenT: rnd(8, 30),
        hop: 0, hopT: rnd(0, 1), waitT: 0, billT: 0, alt: 0, disp: null };
      f.birds.push(b);
    }
    this.flocks.push(f);
    const want = mode ?? this.preferred(f);
    this.settle(f, want, x, z, true);
    return f;
  }

  // ---------------------------------------------------------------------------------------------------- spots
  private nearWater(x: number, z: number, r: number) {
    const R = this.R();
    for (let a = 0; a < TAU; a += TAU / 10) for (const d of [r * 0.4, r]) if (R.isWater(x + Math.cos(a) * d, z + Math.sin(a) * d)) return true;
    return false;
  }
  /** a tree crown near (x, z): its top and radius */
  private tree(x: number, z: number, r: number): { x: number; z: number; y: number; r: number } | null {
    const F = this.host.world.flora;
    let best: { x: number; z: number; y: number; r: number } | null = null, bs = -1;
    F.near(x, z, r, (i) => {
      const c = F.crown(i);
      if (c.h < 2.2) return;
      const s = c.h + Math.random() * 3;
      if (s > bs) { bs = s; best = { x: F.x[i], z: F.z[i], y: this.R().heightAt(F.x[i], F.z[i]) + c.h, r: Math.max(0.6, c.r) }; }
    });
    return best;
  }
  private rock(x: number, z: number, r: number): { x: number; z: number; y: number; r: number } | null {
    let best: { x: number; z: number; y: number; r: number } | null = null, bd = r;
    for (const k of this.R().rocks) {
      if (k.sy < 0.9 || k.kind === 'pebble' || k.kind === 'cave' || k.kind === 'floater') continue;
      const d = Math.hypot(k.x - x, k.z - z);
      if (d < bd) { bd = d; best = { x: k.x, z: k.z, y: k.y + k.sy * (k.kind === 'boulder' ? 0.85 : 0.97), r: Math.max(0.3, Math.min(k.sx, k.sz) * 0.45) }; }
    }
    return best;
  }
  private land(x: number, z: number, r: number, wet = false): [number, number] | null {
    const R = this.R();
    for (let k = 0; k < 24; k++) {
      const a = rnd(0, TAU), d = rnd(0, r), px = clamp(x + Math.cos(a) * d, 4, R.N - 4), pz = clamp(z + Math.sin(a) * d, 4, R.N - 4);
      if (R.isSolid(px, pz)) continue;
      if (wet) { if (R.isWater(px, pz) && this.ground(px, pz) - R.heightAt(px, pz) < 0.35 && this.nearLand(px, pz)) return [px, pz]; continue; }
      if (!R.isWater(px, pz)) return [px, pz];
    }
    return null;
  }
  private nearLand(x: number, z: number) { const R = this.R(); for (let a = 0; a < TAU; a += TAU / 8) if (!R.isWater(x + Math.cos(a) * 2.5, z + Math.sin(a) * 2.5)) return true; return false; }
  private carcass(x: number, z: number, r: number): [number, number] | null {
    for (const c of this.host.world.creatures) if (c.dead && Math.hypot(c.x - x, c.z - z) < r) return [c.x, c.z];
    return null;
  }

  /** what the flock would rather be doing now */
  private preferred(f: Flock): FlockMode {
    const day = daylight.k, sp = f.sp;
    const awake = sp.active === 'night' ? day < 0.35 : sp.active === 'dusk' ? day > 0.1 && day < 0.7 : day > 0.25;
    if (!awake) return 'rest';
    switch (sp.habit) {
      case 'soar': return Math.random() < 0.7 ? 'soar' : 'rest';
      case 'aerial': return Math.random() < 0.65 ? 'soar' : 'rest';
      case 'sea': return Math.random() < 0.55 ? 'soar' : Math.random() < 0.5 ? 'forage' : 'rest';
      case 'night': return Math.random() < 0.6 ? 'soar' : 'rest';
      case 'wader': return Math.random() < 0.75 ? 'forage' : 'rest';
      case 'ground': return Math.random() < 0.8 ? 'forage' : 'rest';
      default: return Math.random() < 0.6 ? 'forage' : 'rest';
    }
  }
  /** choose the flock's spot for a mode and give each bird its slot; instant places them there (spawning) */
  private settle(f: Flock, mode: FlockMode, x: number, z: number, instant = false) {
    const sp = f.sp, sz = this.size(sp);
    f.mode = mode; f.t = 0; f.dur = mode === 'rest' ? rnd(25, 60) : mode === 'forage' ? rnd(30, 75) : rnd(30, 70);
    if (mode === 'soar') {
      const R = this.R();
      const water = sp.habit === 'sea';
      let cx = x, cz = z;
      if (water) { const w = this.land(x, z, 30, true) ?? [x, z]; cx = w[0]; cz = w[1]; }
      f.soar = { x: clamp(cx, 10, R.N - 10), z: clamp(cz, 10, R.N - 10), r: sp.habit === 'soar' ? rnd(10, 18) : sp.habit === 'aerial' ? rnd(6, 11) : rnd(8, 16),
        h: rnd(sp.alt[0], sp.alt[1]), a: rnd(0, TAU), dir: Math.random() < 0.5 ? 1 : -1 };
      f.cx = f.soar.x; f.cz = f.soar.z;
      for (const b of f.birds) { if (instant) this.placeFlying(b, f.soar.x + rnd(-4, 4), f.soar.z + rnd(-4, 4)); else this.takeoff(b); }
      return;
    }
    // where to sit
    let spot: Flock['spot'] = 'ground', at: { x: number; z: number; y: number; r: number } | null = null;
    if (mode === 'rest') {
      if (sp.perch === 'tree') { at = this.tree(x, z, 35); spot = 'tree'; }
      if (!at && (sp.perch === 'rock' || sp.perch === 'tree' || sp.perch === 'shore')) { at = this.rock(x, z, 40); spot = 'rock'; }
    }
    let gx = x, gz = z;
    if (!at) {
      const wet = sp.habit === 'wader' && mode === 'forage';
      const near = sp.id === 'cragraven' ? this.carcass(x, z, 60) : null;
      const p = near ?? this.land(x, z, mode === 'forage' ? 25 : 15, wet) ?? this.land(x, z, 25) ?? [x, z];
      gx = p[0]; gz = p[1]; spot = wet ? 'shore' : 'ground';
    }
    f.spot = spot;
    f.cx = at ? at.x : gx; f.cz = at ? at.z : gz;
    f.r = at ? at.r : Math.max(1.5, sz * 3 * Math.sqrt(f.birds.length));
    for (const b of f.birds) {
      this.slot(b, at);
      if (instant) { b.x = b.sx; b.z = b.sz; b.y = b.sy; b.state = at ? 'perch' : 'ground'; b.pose.fold = 1; b.pose.tuck = 0; b.pose.level = 0; b.vx = b.vy = b.vz = 0; }
      else { b.state = 'land'; b.waitT = rnd(0, 0.6); }
    }
  }
  /** a bird's place at the flock's spot */
  private slot(b: Bird, at: { x: number; z: number; y: number; r: number } | null) {
    const f = b.flock;
    const a = rnd(0, TAU);
    if (at) {
      const d = Math.sqrt(Math.random()) * at.r * 0.75;
      b.sx = at.x + Math.cos(a) * d; b.sz = at.z + Math.sin(a) * d;
      // on a crown the birds sit on its dome
      b.sy = at.y - (d / Math.max(0.5, at.r)) ** 2 * at.r * 0.35;
    } else {
      const d = Math.sqrt(Math.random()) * f.r;
      b.sx = clamp(f.cx + Math.cos(a) * d, 2, this.R().N - 2); b.sz = clamp(f.cz + Math.sin(a) * d, 2, this.R().N - 2);
      b.sy = this.ground(b.sx, b.sz);
      if (f.spot === 'shore') b.sy = Math.max(b.sy - 0.0, this.R().heightAt(b.sx, b.sz));
    }
    b.gy = b.sy;
  }
  private placeFlying(b: Bird, x: number, z: number) {
    b.x = x; b.z = z; b.alt = rnd(b.sp.alt[0], b.sp.alt[1]); b.y = this.ground(x, z) + b.alt;
    const h = rnd(0, TAU); b.vx = Math.sin(h) * b.sp.speed; b.vz = Math.cos(h) * b.sp.speed; b.vy = 0; b.yaw = h;
    b.state = 'fly'; b.pose.fold = 0; b.pose.tuck = 1; b.pose.level = 1;
  }
  private takeoff(b: Bird) {
    if (b.state === 'fly') return;
    b.state = 'fly'; b.disp = null;
    b.alt = rnd(b.sp.alt[0], b.sp.alt[1]);
    const h = b.yaw + rnd(-0.5, 0.5);
    b.vx = Math.sin(h) * b.sp.speed * 0.4; b.vz = Math.cos(h) * b.sp.speed * 0.4; b.vy = b.sp.speed * 0.45;
    b.gliding = false; b.glideT = rnd(0.6, 1.2);
    if (Math.random() < 0.5) play('wing-flap', clamp(0.5 / this.size(b.sp), 0.6, 2.2), this.host.audible(b.x, b.z) * 0.35);
  }

  // ---------------------------------------------------------------------------------------------------- control
  /** the whole flock takes off together and goes somewhere else */
  flush(f: Flock, from?: { x: number; z: number }) {
    const away = from ? Math.atan2(f.cx - from.x, f.cz - from.z) : rnd(0, TAU);
    const d = rnd(25, 45), R = this.R();
    const tx = clamp(f.cx + Math.sin(away) * d, 10, R.N - 10), tz = clamp(f.cz + Math.cos(away) * d, 10, R.N - 10);
    for (const b of f.birds) { b.waitT = rnd(0, 0.25); b.yaw = away + rnd(-0.6, 0.6); }
    f.mode = 'travel'; f.t = 0; f.dur = 999; f.soar = { ...f.soar, x: tx, z: tz };
    for (const b of f.birds) this.takeoff(b);
    if (this.log.length < 200) this.log.push(`${f.sp.name} flock flushed`);
  }
  /** a male starts his courtship display to the nearest female */
  display(b: Bird): boolean {
    if (b.state === 'fly' || b.state === 'land' || b.disp) return false;
    let to: Bird | null = null, bd = 1e9;
    for (const o of b.flock.birds) if (o !== b && o.male !== b.male && o.state !== 'fly') { const d = Math.hypot(o.x - b.x, o.z - b.z); if (d < bd) { bd = d; to = o; } }
    if (!to) return false;
    b.disp = { i: 0, t: 0, to };
    if (this.log.length < 200) this.log.push(`${b.sp.name}: ${b.sp.display.name}`);
    this.host.emit?.('fauna-bird-display', { species: b.sp.id, display: b.sp.display.name, x: b.x, z: b.z });
    return true;
  }
  /** take a bird out of the world as a specimen (a capture, a net): its genes for the splice */
  capture(b: Bird): Specimen {
    b.dead = true;
    const f = b.flock;
    f.birds = f.birds.filter((o) => o !== b);
    if (b.m) b.m.root.removeFromParent();
    if (!f.birds.length) this.flocks = this.flocks.filter((o) => o !== f);
    else if (f.mode !== 'travel') this.flush(f, b);
    const s = specimenOf('bird', b.sp.id, b.sp.name, b.sp.genes, b.male);
    this.host.emit?.('fauna-specimen', s);
    return s;
  }
  /** every flock out of the world */
  clear() { for (const f of this.flocks) for (const b of f.birds) b.m?.root.removeFromParent(); this.flocks = []; }
  dispose() { this.clear(); this.group.removeFromParent(); }

  // ---------------------------------------------------------------------------------------------------- the step
  update(dt: number) {
    for (const f of this.flocks) this.stepFlock(f, dt);
    const see = this.host.seen ?? (() => true);
    for (const f of this.flocks) for (const b of f.birds) {
      if (!b.m) { b.m = makeBirdMesh(b.sp.id); if (b.m) { this.group.add(b.m.root); } }
      if (dt > 0) this.stepBird(b, dt);
      if (b.m) { const v = see(b.x, b.z); b.m.root.visible = v; if (v) this.draw(b); }
    }
  }
  private stepFlock(f: Flock, dt: number) {
    if (dt <= 0) return;
    f.t += dt;
    const sp = f.sp;
    // threats: something big or quick coming near flushes the flock (in a tree they sit tighter)
    f.threatT -= dt;
    if (f.threatT <= 0 && f.mode !== 'travel' && f.mode !== 'soar') {
      f.threatT = 0.4;
      const shy = sp.shy * (f.spot === 'tree' || f.spot === 'rock' ? 0.55 : 1);
      let threat: { x: number; z: number } | null = null;
      this.host.world.near(f.cx, f.cz, shy + f.r, (c) => {
        if (threat || c.dead || c.mass < 2) return;
        const moving = Math.hypot(c.vx, c.vz) > 0.4 || c.mind === 'hunt' || c.mind === 'attack' || c.mind === 'stalk';
        if (!moving && Math.hypot(c.x - f.cx, c.z - f.cz) > shy * 0.5 + f.r) return;
        threat = c;
      });
      if (threat) { this.flush(f, threat); return; }
    }
    // calls
    f.callT -= dt;
    if (f.callT <= 0 && f.birds.length) {
      f.callT = sp.call.every * rnd(0.6, 1.6);
      const b = f.birds[Math.floor(Math.random() * f.birds.length)];
      const vol = this.host.audible(b.x, b.z);
      if (vol > 0.02 && (sp.active !== 'day' || daylight.k > 0.2 || Math.random() < 0.15)) { play(sp.call.snd, sp.call.k * rnd(0.92, 1.08), vol * 0.55); b.billT = 0.45; }
    }
    // the flock's plan
    if (f.mode === 'travel') {
      // flying to the soar target: land when most are near it
      const near = f.birds.filter((b) => Math.hypot(b.x - f.soar.x, b.z - f.soar.z) < 9).length;
      if (near >= Math.ceil(f.birds.length * 0.6) || f.t > 40) this.settle(f, this.preferred(f) === 'soar' ? 'soar' : Math.random() < 0.5 ? 'rest' : 'forage', f.soar.x, f.soar.z);
      return;
    }
    if (f.t > f.dur) {
      const next = this.preferred(f);
      if (next === 'soar') this.settle(f, 'soar', f.cx + rnd(-20, 20), f.cz + rnd(-20, 20));
      else if (f.mode === 'soar' || next !== f.mode || Math.random() < 0.5) {
        // fly off to the next spot
        const R = this.R(), a = rnd(0, TAU), d = rnd(15, 40);
        const hx = (f.home.x + f.cx) / 2, hz = (f.home.z + f.cz) / 2;
        f.soar = { ...f.soar, x: clamp(hx + Math.sin(a) * d, 10, R.N - 10), z: clamp(hz + Math.cos(a) * d, 10, R.N - 10) };
        f.mode = 'travel'; f.t = 0; f.dur = 999;
        for (const b of f.birds) { b.waitT = rnd(0, 1.2); }
        for (const b of f.birds) this.takeoff(b);
      } else { f.t = 0; f.dur = rnd(20, 50); }
      return;
    }
    // displays: by day, a male on the ground or perch
    if ((f.mode === 'rest' || f.mode === 'forage') && daylight.k > 0.3 && f.birds.length > 1 && Math.random() < dt * 0.012 * this.season) {
      const m = f.birds.find((b) => b.male && !b.disp && b.state !== 'fly' && b.state !== 'land');
      if (m) this.display(m);
    }
  }

  private stepBird(b: Bird, dt: number) {
    const f = b.flock, sp = b.sp, P = b.pose, sz = this.size(sp);
    b.billT = Math.max(0, b.billT - dt);
    P.bill = b.billT > 0 ? Math.sin((b.billT / 0.45) * Math.PI) : 0;
    if (b.waitT > 0 && b.state === 'fly' && f.mode !== 'soar') {
      // a beat before it goes: crouch, wings half open
      b.waitT -= dt;
    }
    switch (b.state) {
      case 'fly': this.fly(b, dt, f.mode === 'soar' ? 'soar' : 'travel'); break;
      case 'land': this.landing(b, dt); break;
      case 'perch': case 'ground': this.sit(b, dt); break;
    }
    // smooth the morphs and flight blend
    const flying = b.state === 'fly' || b.state === 'land';
    const near = b.state === 'land' ? Math.hypot(b.sx - b.x, b.sz - b.z, b.sy - b.y) : 99;
    const wantFold = flying ? (b.gliding && sp.habit === 'flock' && sz < 0.4 ? 0.85 : 0) : 1;
    P.fold += (wantFold - P.fold) * Math.min(1, dt * (wantFold > P.fold ? 7 : 12));
    const wantTuck = flying && near > 1.2 ? 1 : 0;
    P.tuck += (wantTuck - P.tuck) * Math.min(1, dt * 5);
    const wantLevel = flying ? 1 : 0;
    P.level += (wantLevel - P.level) * Math.min(1, dt * 5);
  }
  /** flight: steer for the target (a circling point when soaring), keep the cruising height, keep apart */
  private fly(b: Bird, dt: number, how: 'soar' | 'travel') {
    const f = b.flock, sp = b.sp, P = b.pose, sz = this.size(sp);
    let tx: number, tz: number;
    if (how === 'soar') {
      const s = f.soar;
      s.a += (dt * sp.speed / Math.max(4, s.r)) * s.dir / Math.max(1, f.birds.length) * 0.999;
      const k = f.birds.indexOf(b), a = s.a + (k / Math.max(1, f.birds.length)) * (sp.habit === 'soar' ? Math.PI : 1.2) * s.dir;
      tx = s.x + Math.cos(a) * s.r; tz = s.z + Math.sin(a) * s.r;
      if (sp.habit === 'aerial') { tx += Math.sin(this.host.world.time * 0.7 + k) * 5; tz += Math.cos(this.host.world.time * 0.5 + k) * 5; }
    } else { tx = f.soar.x; tz = f.soar.z; }
    const gyHere = this.ground(b.x, b.z);
    const alt = how === 'soar' ? (sp.habit === 'soar' ? f.soar.h : b.alt) : Math.max(b.alt, 3);
    let ty = gyHere + alt;
    // dynamic soaring over the swell (albatrosses, gulls): up and down arcs
    if (sp.habit === 'sea') ty += Math.sin(this.host.world.time * 0.6 + b.id) * alt * 0.45;
    const dx = tx - b.x, dz = tz - b.z, dist = Math.hypot(dx, dz) || 1;
    const spd = sp.speed * (0.85 + 0.15 * Math.sin(b.id * 7.1));
    let ax = (dx / dist) * spd - b.vx, az = (dz / dist) * spd - b.vz;
    // separation and alignment within the flock
    let sx = 0, sz2 = 0, avx = 0, avz = 0, n = 0;
    for (const o of f.birds) {
      if (o === b || o.state !== 'fly') continue;
      const ex = b.x - o.x, ez = b.z - o.z, d = Math.hypot(ex, ez, b.y - o.y);
      if (d < sz * 4 && d > 1e-3) { sx += (ex / d) * (sz * 4 - d); sz2 += (ez / d) * (sz * 4 - d); }
      if (d < 8) { avx += o.vx; avz += o.vz; n++; }
    }
    ax += sx * 2.5; az += sz2 * 2.5;
    if (n) { ax += (avx / n - b.vx) * 0.4; az += (avz / n - b.vz) * 0.4; }
    const turn = sp.habit === 'soar' || sp.habit === 'sea' ? 1.1 : 2.2;
    b.vx += ax * dt * turn; b.vz += az * dt * turn;
    const h = Math.hypot(b.vx, b.vz), cap = spd * 1.25;
    if (h > cap) { b.vx *= cap / h; b.vz *= cap / h; }
    if (b.waitT > 0) { b.vx *= 0.2; b.vz *= 0.2; }
    const climb = clamp((ty - b.y) * 1.2, -spd * 0.5, spd * 0.6);
    b.vy += (climb - b.vy) * Math.min(1, dt * 2.5);
    if (b.waitT > 0) b.vy = Math.max(b.vy, sp.speed * 0.25);
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const R = this.R();
    b.x = clamp(b.x, 1, R.N - 1); b.z = clamp(b.z, 1, R.N - 1);
    const floor = this.ground(b.x, b.z) + 0.5 * sz;
    if (b.y < floor) { b.y = floor; b.vy = Math.max(0, b.vy); }
    // heading, pitch from the climb, roll into the turn
    const yaw = Math.atan2(b.vx, b.vz);
    const dy = angDiff(b.yaw, yaw);
    b.yaw += dy * Math.min(1, dt * 6);
    b.roll += (clamp(-dy * 2.2, -0.8, 0.8) - b.roll) * Math.min(1, dt * 4);
    b.pitch += (clamp(-Math.atan2(b.vy, Math.max(1, h)) * 0.8, -0.6, 0.6) - b.pitch) * Math.min(1, dt * 4);
    // wingbeats: bursts of flapping and glides by species (climbing, slow and starting flights flap)
    b.glideT -= dt;
    const mustFlap = b.vy > 0.8 || h < spd * 0.6 || b.waitT > 0;
    if (b.glideT <= 0) {
      b.gliding = !b.gliding && !mustFlap && Math.random() < sp.glide * 1.2;
      b.glideT = b.gliding ? rnd(0.6, 1.6) * (1 + sp.glide * 3) : rnd(0.4, 1.2) * (1.4 - sp.glide);
    }
    if (mustFlap && b.gliding && sp.glide < 0.8) b.gliding = false;
    const hz = sp.flap * (mustFlap ? 1.15 : 1);
    if (!b.gliding) b.ph += dt * hz * TAU;
    P.amp += ((b.gliding ? 0 : mustFlap ? 1 : 0.8) - P.amp) * Math.min(1, dt * 8);
    P.glide += ((b.gliding ? 1 : 0) - P.glide) * Math.min(1, dt * 5);
    P.flap = b.ph;
    P.walk = 0; P.down = 0; P.preen = 0; P.flare = Math.max(0, P.flare - dt * 2); P.mantle = 0;
    P.tail = -b.pitch * 0.4 + (b.vy < -1 ? 0.2 : 0);
    P.look = clamp(-dy * 0.6, -0.5, 0.5);
  }
  /** coming in: glide down to the slot, flare (wings up, legs down) and touch down */
  private landing(b: Bird, dt: number) {
    const sp = b.sp, P = b.pose;
    if (b.waitT > 0) { b.waitT -= dt; this.fly(b, dt, 'travel'); return; }
    const dx = b.sx - b.x, dz = b.sz - b.z, dy = b.sy - b.y, d = Math.hypot(dx, dz);
    const spd = clamp(d * 1.4, 0.8, sp.speed);
    b.vx += ((dx / Math.max(d, 1e-3)) * spd - b.vx) * Math.min(1, dt * 3);
    b.vz += ((dz / Math.max(d, 1e-3)) * spd - b.vz) * Math.min(1, dt * 3);
    const wantVy = d > 4 ? clamp(dy * 0.6, -3, 2) : clamp(dy * 2.4, -2.5, 3);
    b.vy += (wantVy - b.vy) * Math.min(1, dt * 4);
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (d > 0.3) { const yaw = Math.atan2(b.vx, b.vz); b.yaw += angDiff(b.yaw, yaw) * Math.min(1, dt * 6); }
    b.roll *= 1 - Math.min(1, dt * 4);
    b.pitch += ((d < 3 ? -0.35 : 0) - b.pitch) * Math.min(1, dt * 4);
    // the final flare: rapid beats braking, the tail fanned down
    const close = d < 2.5;
    b.ph += dt * sp.flap * (close ? 1.4 : 0.6) * TAU;
    P.flap = b.ph; P.amp += ((close ? 1 : 0.35) - P.amp) * Math.min(1, dt * 6); P.glide = close ? 0 : 0.6; P.tail = close ? -0.3 : 0;
    b.gliding = false;
    if (d < 0.25 && Math.abs(dy) < 0.25) {
      b.x = b.sx; b.y = b.sy; b.z = b.sz; b.vx = b.vy = b.vz = 0; b.pitch = 0; b.roll = 0;
      b.state = b.flock.spot === 'tree' || b.flock.spot === 'rock' ? 'perch' : 'ground';
      P.amp = 0; P.glide = 0;
    }
  }
  /** on the perch or the ground: look about, preen, peck, walk or hop about the spot, display */
  private sit(b: Bird, dt: number) {
    const f = b.flock, sp = b.sp, P = b.pose, sz = this.size(sp);
    P.amp = 0; P.glide = 0;
    b.lookT -= dt;
    if (b.lookT <= 0) { b.lookT = rnd(0.5, 2.5); b.lookTo = rnd(-0.9, 0.9); }
    P.look += (b.lookTo - P.look) * Math.min(1, dt * 8);
    b.preenT -= dt;
    P.preen += ((b.preenT < 0 && b.preenT > -1.6 ? 1 : 0) - P.preen) * Math.min(1, dt * 5);
    if (b.preenT < -1.6) b.preenT = rnd(10, 30);
    const night = (sp.active === 'day' && daylight.k < 0.25) || (sp.active === 'night' && daylight.k > 0.4);
    if (night) { P.down += (0.25 - P.down) * Math.min(1, dt * 2); P.look *= 0.9; }
    if (b.disp) { this.performDisplay(b, dt); return; }
    P.flare = Math.max(0, P.flare - dt * 1.5); P.mantle = Math.max(0, P.mantle - dt * 2);
    if (b.state === 'perch') { P.walk = 0; b.y = b.sy; return; }
    // foraging: wander about the spot, peck
    const gait = sp.gait;
    const dx = b.sx - b.x, dz = b.sz - b.z, d = Math.hypot(dx, dz);
    b.peckT -= dt;
    const pecking = b.peckT < 0 && b.peckT > -0.35;
    if (b.peckT < -0.35) b.peckT = sp.habit === 'wader' ? rnd(3, 8) : rnd(0.8, 3);
    P.down += ((pecking ? 1 : night ? 0.25 : 0) - P.down) * Math.min(1, dt * (pecking ? 14 : 6));
    if (d < 0.15 || f.mode === 'rest') {
      if (f.mode === 'forage' && Math.random() < dt * (sp.habit === 'wader' ? 0.15 : 0.6)) {
        // the next few steps
        const a = rnd(0, TAU), r = rnd(0.2, f.r);
        const nx = clamp(f.cx + Math.cos(a) * r, 2, this.R().N - 2), nz = clamp(f.cz + Math.sin(a) * r, 2, this.R().N - 2);
        const wet = f.spot === 'shore';
        if (!wet || this.R().isWater(nx, nz)) { b.sx = nx; b.sz = nz; b.sy = this.ground(nx, nz); if (wet) b.sy = this.R().heightAt(nx, nz); }
      }
      P.walk = 0; b.hop = 0;
    } else if (!pecking) {
      const yaw = Math.atan2(dx, dz);
      b.yaw += angDiff(b.yaw, yaw) * Math.min(1, dt * 8);
      if (gait === 'hop') {
        // songbirds hop: both feet together, a little arc
        b.hopT += dt * 3.2;
        const k = b.hopT % 1;
        const step = Math.min(d, sz * 0.9);
        if (k < 0.35) { const s = (step / 0.35) * dt * 3.2; b.x += (dx / d) * s; b.z += (dz / d) * s; b.hop = Math.sin((k / 0.35) * Math.PI) * sz * 0.18; }
        else b.hop = 0;
        P.walk = 0;
      } else {
        const v = Math.max(0.25, sz * (sp.habit === 'wader' ? 0.5 : 1.1));
        const s = Math.min(d, v * dt);
        b.x += (dx / d) * s; b.z += (dz / d) * s;
        b.ph += dt * (v / Math.max(0.05, sz * 0.35)) * Math.PI;
        P.step = b.ph; P.walk = 1;
        // pigeon-style head bob with each stride
        P.down = Math.max(P.down, 0.08 + 0.08 * Math.sin(b.ph * 2));
      }
      b.sy = this.ground(b.x, b.z);
      if (f.spot === 'shore') b.sy = this.R().heightAt(b.x, b.z);
    }
    b.y = b.sy + b.hop;
  }
  /** the courtship display, move by move (life/courtship/defs.ts), on the bird's own bones and morphs */
  private performDisplay(b: Bird, dt: number) {
    const d = b.disp!, P = b.pose, sp = b.sp, sz = this.size(sp);
    const moves = sp.display.moves.filter((m) => m.k !== 'approach');
    const mv: Move | undefined = moves[d.i];
    if (!mv || d.to.dead || d.to.state === 'fly') { b.disp = null; return; }
    const T = d.t, dur = Math.max(0.6, moveTime(mv));
    const env = Math.min(1, T / 0.3, Math.max(0, (dur - T) / 0.3));
    // face the partner (a spin turns away and back)
    const to = Math.atan2(d.to.x - b.x, d.to.z - b.z);
    b.yaw += angDiff(b.yaw, to + (mv.k === 'dance' && mv.style === 'spin' ? T / dur * TAU : 0)) * Math.min(1, dt * 6);
    d.to.lookTo = clamp(angDiff(d.to.yaw, Math.atan2(b.x - d.to.x, b.z - d.to.z)), -0.9, 0.9);
    let flare = 0, mantle = 0, down = 0, hop = 0, tail = 0;
    switch (mv.k) {
      case 'flare': flare = env; mantle = sp.habit === 'wader' || sp.habit === 'sea' || sp.habit === 'soar' ? env * 0.6 : env * 0.2; tail = 0.3 * env; break;
      case 'flash': flare = env * (0.5 + 0.5 * Math.sin(T * mv.hz * TAU)); mantle = flare * 0.3; break;
      case 'bow': { const per = mv.quick ? 0.42 : 1.1; down = Math.sin(((T % per) / per) * Math.PI) * env; flare = 0.3 * env; break; }
      case 'rattle': flare = env; tail = Math.sin(T * 40) * 0.12 * env; mantle = env * 0.3; break;
      case 'gift': down = T < 1.5 ? Math.min(1, T * 2) : 0.2; break;
      case 'song': {
        const ph = (T % mv.gap) / mv.gap;
        if (ph < dt / mv.gap * 1.01 || (T < dt)) { play(mv.snd, (mv.k2 ?? 1) * rnd(0.95, 1.05), this.host.audible(b.x, b.z) * 0.6); b.billT = 0.45; }
        down = -0.25 * env; flare = 0.4 * env; break;
      }
      case 'dance': {
        if (mv.style === 'hop') { const k = (T * 1.8) % 1; hop = Math.sin(k * Math.PI) * sz * 0.35 * env; mantle = env * 0.7; flare = env * 0.5; }
        else if (mv.style === 'strut') { flare = env; tail = 0.25 * env; const a = to + Math.PI / 2; b.x += Math.sin(a) * dt * sz * 0.8 * Math.sign(Math.sin(T * 1.6)); b.z += Math.cos(a) * dt * sz * 0.8 * Math.sign(Math.sin(T * 1.6)); P.walk = 1; b.ph += dt * 6; P.step = b.ph; }
        else if (mv.style === 'sway') { b.lookTo = Math.sin(T * 2.4) * 0.6; flare = 0.5 * env; }
        else if (mv.style === 'mirror') { mantle = env * (0.5 + 0.5 * Math.sin(T * 2.2)); d.to.pose.mantle = mantle; flare = 0.4 * env; }
        else { flare = 0.6 * env; mantle = 0.3 * env; }
        break;
      }
      case 'drum': hop = Math.abs(Math.sin(T * 12)) * sz * 0.04; break;
    }
    P.flare += (flare - P.flare) * Math.min(1, dt * 6);
    P.mantle += (mantle - P.mantle) * Math.min(1, dt * 6);
    P.down += (down - P.down) * Math.min(1, dt * 8);
    P.tail = tail;
    b.hop = hop;
    b.y = (b.state === 'perch' ? b.sy : this.ground(b.x, b.z)) + hop;
    d.t += dt;
    if (d.t >= dur) { d.i++; d.t = 0; if (d.i >= moves.length) { b.disp = null; this.host.emit?.('fauna-bird-courted', { species: sp.id }); } }
  }
  private draw(b: Bird) {
    const m = b.m!;
    m.root.position.set(b.x, b.y, b.z);
    m.root.rotation.set(0, 0, 0);
    m.root.rotation.order = 'YXZ';
    m.root.rotation.set(b.pitch, b.yaw, b.roll);
    // the fold morph wants the wings at rest: blend the mantle off as the wings fold
    const P = b.pose;
    poseBird(m, P);
  }
}
