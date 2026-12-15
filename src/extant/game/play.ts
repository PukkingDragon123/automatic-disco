// EXTANT: one run (DESIGN.md 2). Hollow River and its animals, the player's creature and group, the controls, the
// body sim every frame, the quests and the establishment check, death and the hand-over to CENTURY. The modules it
// holds (feed, combat, calls, brood, senses) call back through the small API at the end (spawn, kill,
// removeCreature, sound, toast, shake). `attract` runs the valley without a player (the title's backdrop).
import * as THREE from 'three';
import type { Screen } from '../../app/engine';
import type { Input } from '../../app/input';
import type { Post } from '../../gfx/post';
import { Sun } from '../../gfx/lights';
import { PALETTES, type Palette } from '../../world/palette';
import { daylight } from '../../game/daylight';
import { sfx, setNight } from '../../audio/audio';
import './sounds';
import { loadRapier } from '../../physics/rapier';
import { PhysicsWorld, G as GRP } from '../../physics/world';
import { BloodDecals, Cell } from '../../gore/decals';
import { Spray } from '../../gore/spray';
import { goreLevel } from '../../gore/fluids';
import { Rand, clamp, clamp01, damp, dampA, lerp, wrapA } from '../../core/rand';
import type { BodyFactory } from '../body';
import { SPECIES } from '../sim/species';
import { baseGenome, diversity, meanGenome, tk, tr, type Genome } from '../sim/genome';
import type { Cause, VitalEnv } from '../sim/vitals';
import type { Adapt } from '../sim/stomach';
import { Clock, Relations } from '../sim/world';
import { freshFacts, QUESTS, saveMeta, applySkills, type Meta } from '../sim/progress';
import type { CenturyInput } from '../sim/century';
import { HollowRiver } from './world';
import { Flora } from './flora';
import { Creature, type Order } from './creature';
import { think, steer } from './ai';
import { Feed } from './feed';
import { Combat } from './combat';
import { Calls, CALLS } from './calls';
import { Brood } from './brood';
import { Senses } from './senses';
import { keepInkless, inkless } from './look';
import { placeholderBody } from './placeholder';
import { prefs } from '../ui/prefs';

export interface RunOpts {
  sp: string; mode: 'pack' | 'solo'; seed: number;
  /** a descendant run: the lineage's genome (skills are applied on top) */
  genome?: Genome | null; year?: number;
  /** the title's backdrop: no player, the camera drifts */
  attract?: boolean;
}
export interface RunEnd { input: CenturyInput; sp: string; gen: number; cause: string; minutes: number; genomes: Genome[]; year: number }
export interface Hud { update(dt: number): void; dispose(): void }

// the creatures team's bodies when they exist (src/extant/creatures/index.ts exports createBody), else placeholders
const EXT = import.meta.glob('../creatures/index.ts');
let factory: Promise<BodyFactory> | null = null;
function bodyFactory(): Promise<BodyFactory> {
  return (factory ??= (async () => {
    const load = EXT['../creatures/index.ts'];
    if (load) try { const m = (await load()) as { createBody?: BodyFactory }; if (m.createBody) return m.createBody; } catch (e) { console.warn('[extant] creature bodies failed; placeholders stand in', e); }
    return placeholderBody;
  })());
}

const PAL: Palette = { ...PALETTES[0], sun: 0xfff0dc, ambient: 0xa9bfd6, groundLight: 0x6b5b42 };
const MOON = new THREE.Color(0x8aa0c8);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector2();
const ORDER_NAME: Record<string, string> = { follow: 'Follow me', hold: 'Hold here', hunt: 'Hunt', scatter: 'Scatter', move: 'Go there' };

export class Game implements Screen {
  readonly scene = new THREE.Scene();
  /** the transparent overlay layer (senses, selection rings) composited over the lit image */
  readonly fx = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.3, 1600);
  W: HollowRiver; flora: Flora;
  readonly clock = new Clock(); readonly rel = new Relations(); readonly facts = freshFacts();
  readonly creatures: Creature[] = [];
  player: Creature | null = null;
  P: PhysicsWorld | null = null;
  spray: Spray; decals: BloodDecals;
  feed: Feed; combat: Combat; calls: Calls; brood: Brood; senses: Senses;
  sun: Sun;
  rand: Rand;
  ready = false;
  // ---- the view
  readonly cam = { yaw: 0.65, dist: 18, zoom: 18, tgt: new THREE.Vector3(), pan: new THREE.Vector3(), shake: 0 };
  get tactical() { return this.cam.dist > 50; }
  /** the ground under the mouse */
  readonly look = new THREE.Vector3();
  // ---- what the HUD draws
  readonly toasts: { msg: string; t: number }[] = [];
  radial: { x: number; y: number; sel: number } | null = null;
  readonly selected = new Set<Creature>();
  box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  paused = false; skills = false; frozen = false;
  over: { cause: string; t: number } | null = null;
  prompt = '';
  pull = 0;
  lying = false; sneakLock = false; skip = 1;
  readonly estab = { alive: 0, gens: 0, den: false, food: 0, ok: false };
  hud: Hud | null = null;
  onEnd: ((e: RunEnd) => void) | null = null;
  /** world seconds the run has lasted (sleep skips count) */
  elapsed = 0;
  readonly questsDone = new Set<string>();
  // ---- internals
  private sweep: () => void;
  private lastMx = 0; private lastMy = 0; private prevB = new Set<number>();
  private lastMash = ''; private callCd = 0; private groomCd = 0; private dodgeCd = 0; private lieT = 0;
  private plant: ReturnType<Flora['nearest']> = null;
  private every = 0; private migT = 0; private nextGroup = 10; private frame = 0;
  private side = 0; private lastSeason: 'wet' | 'dry' = 'wet'; private apexT = -1;
  private readonly foodLog: number[] = [];
  private readonly cells = new Set<number>();
  private rockGrid = new Map<number, [number, number, number][]>();
  private grade0: { sat: number; vig: number } | null = null;
  private post: Post | null = null;
  private rings: THREE.Mesh[] = [];
  private marker: THREE.Mesh;
  private markerT = 0;
  private disposed = false;
  private onUnload = (e: BeforeUnloadEvent) => { if (this.player && !this.player.dead && !this.opts.attract) { e.preventDefault(); e.returnValue = ''; } };

  private constructor(readonly opts: RunOpts, readonly input: Input, readonly meta: Meta) {
    this.rand = new Rand(opts.seed ^ 0x5eed);
    this.sweep = keepInkless(this.scene);
  }
  static async create(opts: RunOpts, input: Input, meta: Meta): Promise<Game> {
    const G = new Game(opts, input, meta);
    await G.build();
    return G;
  }

  private async build() {
    const o = this.opts;
    this.W = new HollowRiver(o.seed);
    this.scene.add(this.W.meshes());
    this.flora = new Flora(this.W, o.seed ^ 0x3c1);
    this.scene.add(this.flora.group);
    this.sun = new Sun(PAL, this.scene);
    this.sun.env.haze = 0.0032; this.sun.env.dry = 0;
    // physics: the ground, the boulders; dropped food and scat roll on them
    try { const R = await loadRapier(); this.P = new PhysicsWorld(R, this.W.ground(), this.scene); } catch (e) { console.warn('[extant] no physics', e); this.P = null; }
    for (const [x, z, s] of this.W.rocks) {
      if (this.P && s > 0.7) this.P.addBody({ kind: 'rock', type: 'fixed', pos: { x, y: this.W.height(x, z) + s * 0.15, z }, shapes: [{ shape: { t: 'ball', r: s * 0.75 } }], group: GRP.STATIC, collide: GRP.ALL, budget: false });
      const k = (Math.floor(x / 20) << 8) | Math.floor(z / 20);
      let l = this.rockGrid.get(k); if (!l) this.rockGrid.set(k, (l = [])); l.push([x, z, s * 0.8]);
    }
    this.spray = new Spray(this.scene, (x, z) => this.W.height(x, z));
    this.decals = new BloodDecals(this.scene);
    this.spray.onLand = (l) => {
      if (goreLevel() === 'off' || l.wall) return;
      const big = l.size > 0.032, rot = Math.atan2(-l.v.z, l.v.x);
      if (l.size < 0.009 && Math.random() > 0.35) return;
      this.decals.add(new THREE.Vector3(l.p.x, this.W.height(l.p.x, l.p.z) + 0.02, l.p.z), null, big ? l.size * 10 : l.size * 12, l.f, { cell: big ? Cell.POOL_A : l.size < 0.009 ? Cell.SPECKS : Cell.SPATTER_A + ((Math.random() * 3) | 0), rot });
    };
    this.feed = new Feed(this); this.combat = new Combat(this); this.calls = new Calls(this); this.brood = new Brood(this);
    this.senses = new Senses(this); this.fx.add(this.senses.group);
    // tactical rings (the group, the selection) and the order marker
    const ringGeo = new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2);
    for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(ringGeo, inkless(new THREE.MeshBasicMaterial({ color: 0xd8e8c8, transparent: true, opacity: 0.7, depthWrite: false }))); m.visible = false; this.rings.push(m); this.fx.add(m); }
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 32).rotateX(-Math.PI / 2), inkless(new THREE.MeshBasicMaterial({ color: 0xf0e0b0, transparent: true, opacity: 0.8, depthWrite: false })));
    this.marker.visible = false; this.fx.add(this.marker);
    this.populate();
    if (!o.attract) this.founders();
    else { const f = this.creatures.find((c) => c.leader && c.sp.id === 'lofthorn'), x = f ? f.pos.x - 12 : 300, z = f ? f.pos.z : 300; this.cam.dist = this.cam.zoom = 34; this.cam.yaw = 2.2; this.cam.tgt.set(x, this.W.height(x, z) + 2, z); }
    this.clock.t += o.attract ? 360 * 0.4 : 0;
    addEventListener('beforeunload', this.onUnload);
    this.ready = true;
  }

  // ------------------------------------------------------------------------------------------------ the valley's animals
  private populate() {
    const r = this.rand, W = this.W;
    const herd = (id: string, n: number, x: number, z: number, spread: number) => {
      const g = this.nextGroup++;
      for (let i = 0; i < n; i++) {
        const a = r.range(0, 6.28), d = r.range(0, spread);
        const c = this.spawn(id, clamp(x + Math.sin(a) * d, 20, 580), clamp(z + Math.cos(a) * d, 20, 580), { age: r.range(0.28, 0.8), group: g, sex: i % 2 ? 'f' : 'm' });
        c.leader = i === 0; c.home.set(x, 0, z);
      }
    };
    const dry = (x: number, z: number) => W.depth(x, z) < 0.05;
    const spot = (test: (x: number, z: number) => boolean, near?: [number, number, number]) => {
      for (let i = 0; i < 200; i++) {
        const x = near ? near[0] + r.range(-near[2], near[2]) : r.range(40, 560), z = near ? near[1] + r.range(-near[2], near[2]) : r.range(40, 560);
        if (x > 15 && x < 585 && z > 15 && z < 585 && dry(x, z) && test(x, z)) return [x, z] as const;
      }
      return [300, 300] as const;
    };
    const start = this.startAt();
    const far = (x: number, z: number) => Math.hypot(x - start[0], z - start[1]) > 110;
    // grazing herds on the flats beside the river
    for (let i = 0; i < 2; i++) { const zz = 90 + i * 300 + r.range(-25, 25); const [x, z] = spot((x, z) => far(x, z) && W.riverDist(x, z) > 30 && W.riverDist(x, z) < 90, [W.riverX(zz), zz, 70]); herd('lofthorn', r.int(5, 7), x, z, 10); }
    // wallowers at their mud
    for (const i of [1, 4]) { const w = W.wallows[i]; herd('wallowmaw', 3, w.x + w.r + 2, w.z, 5); }
    // ambushers in the deep pools
    for (const i of [0, 2]) { const z = W.pools[i]; const c = this.spawn('sawjaw', W.riverX(z), z, { age: r.range(0.35, 0.8), group: 0 }); c.home.set(c.pos.x, 0, z); }
    // a Vireth pack in the woods
    { const [x, z] = spot((x, z) => far(x, z) && W.forestK(x, z) > 0.5); herd('vireth', 3, x, z, 5); }
    // the apex on its outcrop
    { const oc = W.outcrops[0]; const c = this.spawn('kharvos', oc.x + oc.r + 8, oc.z, { age: 0.55, group: 0, sex: 'm' }); c.home.set(oc.x, 0, oc.z); }
    // the playable kinds in the wild: rivals, mates, cross-breeding partners
    for (const id of ['rhakka', 'ommuk', 'skirl']) {
      const n = id === 'skirl' ? 5 : id === 'ommuk' ? 2 : 3;
      const [x, z] = id === 'skirl' ? spot((x, z) => far(x, z), [W.outcrops[1].x, W.outcrops[1].z, 30]) : spot((x, z) => far(x, z) && W.riverDist(x, z) < 140);
      herd(id, n, x, z, 6);
    }
  }
  private startAt(): [number, number] {
    const W = this.W, z = W.fords[1] + 12, side = W.riverX(z) < 300 ? 1 : -1;
    let x = W.riverX(z) + side * 34;
    // dry ground, clear of the wallows' mud
    for (let i = 0; i < 30 && (W.depth(x, z) > 0.02 || W.wallowQ(x, z) < 1.6); i++) x += side * 4;
    return [x, z];
  }
  /** the player and, in pack mode, its founders */
  private founders() {
    const o = this.opts, sp = SPECIES[o.sp], r = this.rand;
    const nodes = this.meta.nodes[o.sp] ?? [];
    const base = o.genome ?? baseGenome(o.sp, o.seed);
    const [x, z] = this.startAt();
    const n = o.mode === 'pack' ? clamp(Math.round((sp.group[0] + sp.group[1]) / 2) + 1, 3, 5) : 1;
    for (let i = 0; i < n; i++) {
      const g = applySkills(i === 0 ? { ...base } : { ...baseGenome(o.sp, o.seed + i * 7919), gen: base.gen ?? 1, line: base.line ?? o.seed }, nodes);
      const a = (i / n) * 6.28, d = i ? 3 + sp.length : 0;
      const c = this.spawn(o.sp, x + Math.sin(a) * d, z + Math.cos(a) * d, { age: i ? r.range(0.27, 0.4) : 0.27, group: 1, genome: g, sex: i % 2 ? 'f' : 'm' });
      c.bond = 66 + r.range(0, 10);
      if (i === 0) { c.isPlayer = true; c.leader = true; c.bond = 100; c.lockFace = false; this.player = c; }
      else c.order = { kind: 'follow', t: 0 };
    }
    const P = this.player;
    this.cam.dist = this.cam.zoom = 10 + P.length * 2.2;
    this.cam.tgt.copy(P.pos);
    this.side = Math.sign(P.pos.x - this.W.riverX(P.pos.z));
    this.toast(o.mode === 'pack' ? `${n} ${sp.name} founders. Establish the species: 12 alive, 2 generations, a den, food.` : `A lone ${sp.name}. Find a mate, claim a den, raise young.`);
  }

  // ------------------------------------------------------------------------------------------------ the frame
  update(dt: number, t: number) {
    if (!this.ready || this.disposed) return;
    void t;
    this.sweep();
    const I = this.input;
    this.frame++;
    if (!this.opts.attract && !this.over) {
      if (I.hit('Escape')) { if (this.skills) this.skills = false; else if (this.radial) this.radial = null; else this.paused = !this.paused; }
      if (I.hit('Tab')) this.skills = !this.skills;
    }
    if (this.frozen || this.paused || this.skills) { this.camera3(dt); this.hud?.update(dt); this.endInput(); return; }
    const sdt = dt * this.skip;
    this.clock.t += sdt; this.elapsed += sdt;
    const C = this.clock, W = this.W;
    // ---- the season on the land: the water falls, the grass cures, the light turns
    W.U.uDrop.value = C.waterDrop; W.U.uDry.value = C.dryK; W.U.uTime.value += dt;
    this.flora.update(sdt, C.grow);
    // ---- the player
    if (this.player && !this.player.dead && !this.over) this.control(dt);
    else if (this.player && this.player.dead) { this.player.want.set(0, 0, 0); this.radial = null; }
    // ---- the animals think and steer
    for (const c of this.creatures) {
      c.busy = Math.max(0, c.busy - dt); c.attackCd = Math.max(0, c.attackCd - dt); c.stunT = Math.max(0, c.stunT - dt);
      c.dodgeT = Math.max(0, c.dodgeT - dt); c.alarmT = Math.max(0, c.alarmT - dt);
      if (c.dead || c.isPlayer) continue;
      if (c.order?.kind === 'scatter') { c.order.t -= dt; if (c.order.t <= 0) c.order = { kind: 'follow', t: 0 }; }
      c.think -= dt;
      if (c.think <= 0) { c.think = 0.35 + Math.random() * 0.35; think(this, c); }
      steer(this, c, dt);
    }
    this.brood.update(sdt);
    // ---- grapple, movement, rocks, the bodies
    const g = this.combat.grapple;
    if (g && !(g.a.isPlayer || g.b.isPlayer)) this.combat.updateAIGrapple(dt, false);
    const far2 = (130 + this.cam.dist) ** 2;
    for (let i = 0; i < this.creatures.length; i++) {
      const c = this.creatures[i];
      c.move(dt, W);
      if (!c.dead) this.rocksOut(c);
      const b = c.body; if (!b) continue;
      b.root.position.x = c.pos.x; b.root.position.z = c.pos.z;
      c.animAcc += dt;
      const d2 = (c.pos.x - this.cam.tgt.x) ** 2 + (c.pos.z - this.cam.tgt.z) ** 2;
      if (d2 > far2 && (this.frame + i) % 4 !== 0) continue;
      b.drive(c.animAcc, { vel: c.vel, face: c.face, gait: c.gait, ground: this.ground, water: this.water, lookAt: c.isPlayer ? this.look : c.target && !c.target.dead && c.dist(c.target) < 30 ? c.target.pos : null });
      c.animAcc = 0;
    }
    this.separate();
    // ---- the body sim: digestion, needs, age, death
    this.bodies(sdt);
    this.feed.update(sdt); this.calls.update(dt);
    this.P?.update(dt);
    this.spray.update(dt, { dir: this.sun.dir, col: this.sun.light.color, amb: this.sun.hemi.color });
    this.decals.update(this.clock.t);
    // ---- run bookkeeping once a second: facts, quests, the establishment check, migrants
    this.every += dt;
    if (this.every >= 1) { this.every = 0; if (!this.opts.attract) this.bookkeep(); this.migrants(); }
    // ---- the toasts age, the end comes
    for (const x of this.toasts) x.t += dt;
    while (this.toasts.length && this.toasts[0].t > 6) this.toasts.shift();
    if (this.over) { this.over.t += dt; if (this.over.t > 4 && this.onEnd) { const f = this.onEnd; this.onEnd = null; f(this.runEnd()); } }
    this.senses.update(dt, !!this.player && !this.player.dead && I.down('v'));
    this.light();
    this.camera3(dt);
    this.tacticalRings(dt);
    this.hud?.update(dt);
    this.endInput();
  }
  private ground = (x: number, z: number) => this.W.height(x, z);
  private water = (x: number, z: number) => this.W.water(x, z);
  private endInput() {
    const I = this.input;
    this.prevB = new Set(I.buttons); this.lastMx = I.mx; this.lastMy = I.my;
    I.endFrame();
  }
  /** animals do not stand inside each other: overlapping pairs part, the lighter one more */
  private separate() {
    const L = this.creatures, n = L.length, g = this.combat.grapple;
    for (let i = 0; i < n; i++) {
      const a = L[i]; if (a.dead) continue;
      for (let j = i + 1; j < n; j++) {
        const b = L[j]; if (b.dead) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, m = (a.radius + b.radius) * 0.85;
        if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
        const d = Math.hypot(dx, dz);
        if (d >= m) continue;
        if (g && ((g.a === a && g.b === b) || (g.a === b && g.b === a))) continue;
        const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0, push = (m - d) * 0.5, wa = b.mass / (a.mass + b.mass);
        a.pos.x -= ux * push * wa * 2; a.pos.z -= uz * push * wa * 2;
        b.pos.x += ux * push * (1 - wa) * 2; b.pos.z += uz * push * (1 - wa) * 2;
      }
    }
  }
  /** keep animals out of the boulders */
  private rocksOut(c: Creature) {
    const gx = Math.floor(c.pos.x / 20), gz = Math.floor(c.pos.z / 20);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = this.rockGrid.get(((gx + i) << 8) | (gz + j)); if (!l) continue;
      for (const [x, z, r] of l) {
        const dx = c.pos.x - x, dz = c.pos.z - z, d = Math.hypot(dx, dz), m = r + c.radius * 0.6;
        if (d < m && d > 1e-3 && r > 0.6) { c.pos.x = x + dx / d * m; c.pos.z = z + dz / d * m; }
      }
    }
  }

  // ------------------------------------------------------------------------------------------------ the player's controls
  private control(dt: number) {
    const I = this.input, P = this.player, C = this.cam;
    const lmb = I.buttons.has(0), rmb = I.buttons.has(2), lmbHit = lmb && !this.prevB.has(0), rmbHit = rmb && !this.prevB.has(2);
    const lmbUp = !lmb && this.prevB.has(0);
    this.pickGround(this.look);
    this.callCd -= dt; this.groomCd -= dt; this.dodgeCd -= dt;
    // ---- held in a grapple: mash A/D (alternate) to break free, or as the holder: LMB pins, Space throws
    const g = this.combat.grapple;
    if (g && (g.a === P || g.b === P)) {
      const a = I.hit('a'), d = I.hit('d');
      const mash = (a && this.lastMash !== 'a') || (d && this.lastMash !== 'd');
      if (a) this.lastMash = 'a'; if (d) this.lastMash = 'd';
      if (g.a === P) this.combat.updateGrapple(dt, mash, lmb, I.hit(' ')); else this.combat.updateAIGrapple(dt, mash);
      P.want.set(0, 0, 0);
      this.prompt = g.a === P ? 'Holding — LMB pin, Space throw. It struggles: tap A / D to keep the grip.' : 'Held! Tap A and D in turn to break free.';
      return;
    }
    // ---- movement: camera-relative WASD; Shift runs, Ctrl (or Z to lock) sneaks
    if (I.hit('z')) this.sneakLock = !this.sneakLock;
    let mx = 0, mz = 0;
    const tug = this.feed.tug;
    if (I.down('w')) mz += 1; if (I.down('s') && !tug) mz -= 1; if (I.down('d')) mx += 1; if (I.down('a')) mx -= 1;
    const fx = -Math.sin(C.yaw), fz = -Math.cos(C.yaw), rx = Math.cos(C.yaw), rz = -Math.sin(C.yaw);
    let wx = fx * mz + rx * mx, wz = fz * mz + rz * mx;
    const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
    const sneak = I.down('Control') || this.sneakLock, run = I.down('Shift') && !sneak;
    if (P.gait !== 'swim') P.gait = sneak ? 'sneak' : run ? 'run' : 'trot';
    if (wl > 0 && this.lying) { this.lying = false; P.sleeping = false; this.brood.stopLie(); }
    const spd = P.topSpeed(P.gait);
    P.want.set(wx * spd, 0, wz * spd);
    if (wl > 0) C.pan.multiplyScalar(Math.exp(-dt * 3));
    // ---- facing: the body turns to the mouse when still, sneaking or fighting; the head always looks at it
    const ma = Math.atan2(this.look.x - P.pos.x, this.look.z - P.pos.z), still = Math.hypot(P.vel.x, P.vel.z) < 0.6;
    P.lockFace = !this.tactical && (still || sneak || P.attackCd > 0.1 || !!tug);
    if (P.lockFace && !tug && I.overCanvas) P.face = dampA(P.face, ma, still ? 6 : 9, dt);
    // ---- the tug: pull the mouse back (down the screen) or hold S
    if (tug) {
      const dy = (I.my - this.lastMy) / Math.max(dt, 1e-3);
      const raw = Math.max(0, dy / 260) + (I.down('s') ? 1.1 : 0);
      this.pull = damp(this.pull, Math.min(2.2, raw), 12, dt);
      this.feed.playerTug(P, dt, this.pull, I.down('e') || lmb);
    } else this.pull = 0;
    // ---- tactical zoom: drag-select the group, right-click to order
    if (this.tactical) this.rts(lmb, lmbHit, lmbUp, rmbHit);
    else {
      this.box = null;
      if (lmbHit && !tug) this.primary(P);
      if (rmbHit) { const ks = this.combat.kinds(P); this.strike(P, ks[1] ?? ks[0]); }
    }
    // ---- E eats (a carcass, food on the ground, a plant); held to keep grazing
    if (I.hit('e') && !tug) {
      if (!this.feed.playerBite(P) && !this.feed.playerPick(P)) {
        this.plant = this.plantInFront(P);
        if (!this.plant) this.toast('Nothing to eat within reach.');
      }
    }
    if (this.plant && I.down('e')) { if (!this.feed.graze(P, this.plant, dt)) this.plant = null; } else this.plant = null;
    // ---- F drinks
    if (I.down('f')) {
      const mx2 = P.pos.x + Math.sin(P.face) * P.reach * 0.8, mz2 = P.pos.z + Math.cos(P.face) * P.reach * 0.8;
      if (this.W.depth(mx2, mz2) > 0.03 || this.W.depth(P.pos.x, P.pos.z) > 0.05) { P.want.set(0, 0, 0); this.feed.drink(P, dt); }
      else if (I.hit('f')) this.toast('No water within reach.');
    }
    // ---- P: scat
    if (I.hit('p') && !this.feed.poop(P)) this.toast(P.st.bowelFill < 0.2 ? 'Nothing to pass yet.' : 'Not now.');
    // ---- C: the call radial (a tap is a contact call)
    if (I.hit('c')) this.radial = { x: I.mx, y: I.my, sel: -1 };
    if (this.radial) {
      const dx = I.mx - this.radial.x, dy = I.my - this.radial.y;
      this.radial.sel = Math.hypot(dx, dy) > 28 ? Math.floor((((Math.atan2(dx, -dy) + Math.PI * 2 + Math.PI / 6) % (Math.PI * 2)) / (Math.PI * 2)) * 6) % 6 : -1;
      if (!I.down('c')) {
        const sel = this.radial.sel; this.radial = null;
        if (this.callCd <= 0) { this.callCd = 1.2; this.calls.call(P, CALLS[sel < 0 ? 0 : sel].id); }
      }
    }
    // ---- Space: dodge
    if (I.hit(' ') && this.dodgeCd <= 0 && P.vit.stamina >= 10) {
      const dx = wl > 0 ? wx : -Math.sin(P.face), dz = wl > 0 ? wz : -Math.cos(P.face), k = P.sp.speed.run * 1.05;
      P.vel.x = dx * k; P.vel.z = dz * k; P.dodgeT = 0.4; this.dodgeCd = 0.9; P.vit.stamina -= 10;
      this.sound('ex-whoosh', P.pos, Math.cbrt(P.mass / 60), 0.7);
    }
    // ---- L: lie down (a den after a while), sleep when tired
    if (I.hit('l')) { this.lying = !this.lying; if (this.lying) { void P.body?.act('lie'); this.lieT = 0; } else { P.sleeping = false; this.brood.stopLie(); } }
    this.skip = 1;
    if (this.lying) {
      P.want.set(0, 0, 0); this.lieT += dt; this.brood.lie(P, dt);
      const den = this.brood.den && P.dist(this.brood.den) < 10;
      if (this.lieT > 1.5 && (P.vit.fatigue > 20 || this.clock.night) && !P.sleeping) { P.sleeping = true; void P.body?.act('sleep'); this.toast(den ? 'Asleep in the den: time passes quickly.' : 'Asleep in the open.'); }
      if (P.sleeping) {
        const danger = this.creatures.some((o) => !o.dead && o.group !== 1 && o.sp.diet.meat > 0.5 && o.mass > P.mass * 0.3 && P.dist(o) < 45 && (o.mode === 'chase' || o.mode === 'stalk'));
        if (danger) { P.sleeping = false; this.lying = false; this.toast('You wake: something is hunting close by.'); }
        else if (den) this.skip = 6;
        if (P.vit.fatigue < 2 && !this.clock.night) { P.sleeping = false; this.lying = false; this.toast('Rested.'); }
      }
    }
    // ---- G: groom the nearest of the group (the bond grows)
    if (I.hit('g') && this.groomCd <= 0) {
      const o = this.nearestOf(P, (c) => c.group === 1 && !c.isPlayer, P.reach + 2);
      if (o) { this.groomCd = 2.5; o.bond = Math.min(100, o.bond + 6); this.rel.note(o.id, P.id, 'groomed', 1, this.clock.t); void P.body?.act('sniff'); this.toast(`Groomed ${o.sp.name} ${o.id.split('-')[1]}: bond ${Math.round(o.bond)}.`); }
      else this.toast('No one of the group close enough to groom.');
    }
    // ---- 1-4: orders to the selection (or the whole group)
    for (const [k, kind] of [['1', 'follow'], ['2', 'hold'], ['3', 'hunt'], ['4', 'scatter']] as const) if (I.hit(k)) this.order(kind);
    // ---- what the space in front offers (the prompt line)
    if (this.frame % 10 === 0) this.prompt = this.offer(P);
  }
  /** LMB in the close view: attack what is in reach, else bite into a carcass, else graze */
  private primary(P: Creature) {
    const ks = this.combat.kinds(P), tgt = this.combat.inReach(P, ks[0]);
    if (tgt && !tgt.dead) { this.strike(P, ks[0], tgt); return; }
    if (this.feed.playerBite(P)) return;
    const p = this.plantInFront(P);
    if (p) { this.plant = null; this.feed.graze(P, p, 0); return; }
    this.strike(P, ks[0]);
  }
  private strike(P: Creature, kind: ReturnType<Combat['kinds']>[number], tgt: Creature | null = null) {
    tgt ??= this.combat.inReach(P, kind);
    if (tgt) P.face = Math.atan2(tgt.pos.x - P.pos.x, tgt.pos.z - P.pos.z);
    const dom = !!tgt && tgt.group === 1;
    if (!this.combat.attack(P, kind, tgt, dom) && P.vit.stamina < 8) this.toast('Too winded to strike.');
  }
  private plantInFront(P: Creature) {
    const x = P.pos.x + Math.sin(P.face) * P.reach * 0.6, z = P.pos.z + Math.cos(P.face) * P.reach * 0.6, r = P.reach + 1.2;
    const kinds = P.sp.diet.plant > 0.6 ? (['grass', 'leaf', 'fruit'] as const) : (['fruit', 'leaf', 'grass'] as const);
    for (const k of kinds) { const p = this.flora.nearest(x, z, k, r); if (p) return p; }
    return null;
  }
  private offer(P: Creature): string {
    if (this.feed.tug) return this.feed.tug.grip ? 'Pull back (mouse down, or S) to tear a chunk free.' : 'Biting…';
    if (this.lying) return P.sleeping ? 'Sleeping. Move to wake.' : this.brood.den && P.dist(this.brood.den) < 8 ? 'Resting in the den. L to stand.'
      : this.W.depth(P.pos.x, P.pos.z) >= 0.05 ? 'Lying in the shallows: a den needs dry ground. L to stand.' : 'Lying down. Stay a while to make this your den; L to stand.';
    const ks = this.combat.kinds(P), t = this.combat.inReach(P, ks[0]);
    if (t && !t.dead) return t.group === 1 ? `LMB: a dominance bite on ${t.sp.name}` : `LMB ${ks[0]}${ks[1] ? ', RMB ' + ks[1] : ''}: ${t.sp.name}`;
    const front = _v.set(P.pos.x + Math.sin(P.face) * P.reach, 0, P.pos.z + Math.cos(P.face) * P.reach);
    for (const k of this.feed.carcasses) if (k.meat > 0.05 && Math.hypot(k.c.pos.x - front.x, k.c.pos.z - front.z) < P.reach + k.c.length * 0.5 + 1) return `E / LMB: feed on the ${k.c.sp.name} carcass${k.rot > 0.55 ? ' (rotten)' : ''}`;
    for (const it of this.feed.items) if (Math.hypot(it.obj.position.x - front.x, it.obj.position.z - front.z) < P.reach + 0.6) return `E: eat the ${it.kind}`;
    if (this.W.depth(front.x, front.z) > 0.03) return 'F: drink';
    const p = this.plantInFront(P);
    if (p) return `E (hold): ${p.kind === 'grass' ? 'graze' : p.kind === 'leaf' ? 'browse the shrub' : 'take a cone'}`;
    if (P.st.bowelFill > 0.6) return 'P: your bowel is full';
    return '';
  }
  private nearestOf(P: Creature, f: (c: Creature) => boolean, r: number) {
    let best: Creature | null = null, bd = r;
    for (const c of this.creatures) { if (c.dead || c === P || !f(c)) continue; const d = P.dist(c); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  /** an order to the selection (or the whole group) */
  order(kind: Order['kind'], at?: THREE.Vector3, target?: Creature | null) {
    const P = this.player; if (!P) return;
    const list = this.selected.size ? [...this.selected].filter((c) => !c.dead) : this.creatures.filter((c) => c.group === 1 && !c.isPlayer && !c.dead);
    if (!list.length) { this.toast('No one to order.'); return; }
    if (kind === 'hunt' && !target) {
      target = this.creatureAt(this.look, 5, (c) => c.group !== 1) ?? this.nearestOf(P, (c) => c.group !== 1 && c.sp.id !== P.sp.id && c.mass < P.mass * list.length * 1.5, 90);
      if (!target) { this.toast('Nothing to hunt in range.'); return; }
    }
    list.forEach((c, i) => {
      const o: Order = { kind, t: kind === 'scatter' ? 8 : 0 };
      if (kind === 'hold') o.at = c.pos.clone();
      if (kind === 'move' && at) { const a = (i / list.length) * 6.28, d = list.length > 1 ? 2 + c.length : 0; o.at = at.clone().add(_w.set(Math.sin(a) * d, 0, Math.cos(a) * d)); }
      if (kind === 'hunt') o.target = target;
      c.order = o; c.think = 0;
      if (kind === 'follow') { c.mode = 'follow'; c.target = P; }
    });
    this.toast(`${ORDER_NAME[kind]}${kind === 'hunt' && target ? ': ' + target.sp.name : ''} (${list.length})`);
    if (at) { this.marker.position.set(at.x, this.W.height(at.x, at.z) + 0.15, at.z); this.marker.visible = true; this.markerT = 1.2; }
  }
  private creatureAt(p: THREE.Vector3, r: number, f: (c: Creature) => boolean) {
    let best: Creature | null = null, bd = r;
    for (const c of this.creatures) { if (c.dead || !f(c)) continue; const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z) - c.radius; if (d < bd) { bd = d; best = c; } }
    return best;
  }
  private rts(lmb: boolean, lmbHit: boolean, lmbUp: boolean, rmbHit: boolean) {
    const I = this.input;
    if (lmbHit) this.box = { x0: I.mx, y0: I.my, x1: I.mx, y1: I.my };
    if (this.box && lmb) { this.box.x1 = I.mx; this.box.y1 = I.my; }
    if (this.box && lmbUp) {
      const b = this.box; this.box = null;
      const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
      if (!I.down('Shift')) this.selected.clear();
      if (x1 - x0 < 6 && y1 - y0 < 6) { const c = this.creatureAt(this.look, 4, (c) => c.group === 1 && !c.isPlayer); if (c) this.selected.add(c); }
      else for (const c of this.creatures) {
        if (c.dead || c.group !== 1 || c.isPlayer) continue;
        _v.copy(c.pos).project(this.camera);
        const sx = (_v.x + 1) / 2 * innerWidth, sy = (1 - _v.y) / 2 * innerHeight;
        if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && _v.z < 1) this.selected.add(c);
      }
    }
    if (rmbHit) {
      const t = this.creatureAt(this.look, 4, (c) => c.group !== 1);
      if (t) this.order('hunt', undefined, t); else this.order('move', this.look.clone());
    }
  }
  private tacticalRings(dt: number) {
    const on = this.tactical || this.selected.size > 0;
    let i = 0;
    if (on) for (const c of this.creatures) {
      if (i >= this.rings.length) break;
      if (c.dead || c.group !== 1) continue;
      const m = this.rings[i++], sel = this.selected.has(c), r = c.radius * 1.6 + (this.tactical ? this.cam.dist * 0.012 : 0);
      m.visible = true; m.position.set(c.pos.x, c.pos.y + 0.12, c.pos.z); m.scale.setScalar(r);
      (m.material as THREE.MeshBasicMaterial).color.setHex(c.isPlayer ? 0xf0d890 : sel ? 0x9fe07a : 0xc8d4c0);
      (m.material as THREE.MeshBasicMaterial).opacity = sel || c.isPlayer ? 0.85 : 0.4;
    }
    for (; i < this.rings.length; i++) this.rings[i].visible = false;
    if (this.markerT > 0) { this.markerT -= dt; this.marker.scale.setScalar(1 + (1.2 - this.markerT) * 1.5); (this.marker.material as THREE.MeshBasicMaterial).opacity = Math.max(0, this.markerT / 1.2) * 0.8; this.marker.visible = this.markerT > 0; }
  }
  private pickGround(out: THREE.Vector3) {
    const I = this.input;
    _n.set((I.mx / innerWidth) * 2 - 1, -(I.my / innerHeight) * 2 + 1);
    this.ray.setFromCamera(_n, this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    let h = this.player ? this.player.pos.y : this.cam.tgt.y;
    for (let i = 0; i < 4; i++) { const t = (h - o.y) / d.y; if (!(t > 0)) break; out.set(o.x + d.x * t, h, o.z + d.z * t); h = this.W.height(clamp(out.x, 0, 600), clamp(out.z, 0, 600)); }
    out.y = h;
    return out;
  }
  private ray = new THREE.Raycaster();

  // ------------------------------------------------------------------------------------------------ the body sim
  private bodies(sdt: number) {
    const C = this.clock, W = this.W, den = this.brood.den, P = this.player;
    for (const c of [...this.creatures]) {
      if (c.dead) continue;
      // age: a life is the species' minutes; the body grows into its proportions
      c.age += sdt / (c.sp.lifeMin * 60 * tk(c.g, 'stamina', 0.92, 1.08));
      if (c.age >= 1) { this.kill(c, 'old age', null); continue; }
      const depth = W.depth(c.pos.x, c.pos.z);
      const env: VitalEnv = {
        activity: c.activity(), submerged: depth / Math.max(0.2, c.height), sleeping: c.sleeping,
        airT: C.airT - W.forestK(c.pos.x, c.pos.z) * 4 * C.daylight - (depth > 0.4 ? 3 : 0) + (W.isWallow(c.pos.x, c.pos.z) ? -2 : 0),
        den: !!den && c.group === 1 && c.dist(den) < 10, thirst: C.thirst, age: c.age,
      };
      const dk = (tr(c.g, 'diet') - 0.5) * 0.4, ad: Adapt = { meat: clamp01(c.sp.diet.meat - dk), plant: clamp01(c.sp.diet.plant + dk), carrion: c.sp.diet.carrion };
      const y = c.st.tick(sdt, ad, tk(c.g, 'metab', 0.85, 1.15));
      c.vit.tick(sdt, env, y, c.mass);
      if (!c.vit.alive) { this.kill(c, c.vit.cause ?? 'disease', c.killer); continue; }
      // what will not stay down comes up; a full bowel empties itself
      if (c.vit.toxin > 55 && c.st.pieces.some((p) => p.tox > 0.3)) c.st.urge = 'toxic';
      if (c.st.urge && c.busy <= 0) this.feed.vomit(c);
      if (c.st.bowelFill >= 1) { if (this.feed.poop(c, true) && c.isPlayer) this.toast('You could not hold it any longer.'); }
      else if (!c.isPlayer && c.st.bowelFill > 0.55 && Math.random() < sdt * 0.04) this.feed.poop(c);
      // the young: a juvenile of the group counts
      if (c.group === 1 && c.parents && !c.juvSeen && c.age >= 0.08) { c.juvSeen = true; this.facts.juveniles++; }
    }
    if (P && !P.dead && P.stage === 'elder') this.facts.elder = true;
    // one body a frame grows into its age
    const a = this.creatures[this.frame % Math.max(1, this.creatures.length)];
    if (a && !a.dead) { a.syncSize(); a.body?.setAge(a.age); }
  }

  // ------------------------------------------------------------------------------------------------ bookkeeping
  private bookkeep() {
    const P = this.player; if (!P) return;
    const f = this.facts, grp = this.creatures.filter((c) => c.group === 1 && !c.dead);
    f.group = Math.max(f.group, grp.length);
    // the home range: 50 m cells the group has used
    for (const c of grp) this.cells.add(Math.floor(c.pos.x / 50) * 16 + Math.floor(c.pos.z / 50));
    // river crossings with the group
    if (!P.dead) {
      const s = Math.sign(P.pos.x - this.W.riverX(P.pos.z));
      if (s !== this.side && s !== 0) { this.side = s; if (grp.filter((c) => !c.isPlayer && c.dist(P) < 45).length >= 3) f.crossings++; }
    }
    // a whole dry season lived through
    const season = this.clock.season;
    if (season !== this.lastSeason) { if (season === 'wet' && !P.dead) f.dryDone++; this.toast(season === 'dry' ? 'The dry season begins: the water falls, the herds move to the lake.' : 'The rains return.'); this.lastSeason = season; }
    // hunted by the apex and still alive
    const hunted = this.creatures.some((c) => c.sp.role === 'apex' && !c.dead && c.target === P && (c.mode === 'chase' || c.mode === 'stalk'));
    if (hunted) this.apexT = 0; else if (this.apexT >= 0) { this.apexT += 1; if (this.apexT > 20 && !P.dead) { f.apexEscape = true; this.apexT = -1; } }
    // food security: the group's mean energy over the last two minutes
    const e = grp.length ? grp.reduce((s, c) => s + c.vit.energy + c.vit.fat * 0.5, 0) / grp.length : 0;
    this.foodLog.push(e); if (this.foodLog.length > 120) this.foodLog.shift();
    const food = this.foodLog.reduce((s, x) => s + x, 0) / this.foodLog.length;
    const gens = new Set(grp.map((c) => Number(c.g.gen ?? 1))).size;
    const eggs = this.brood.nests.reduce((s, n) => s + n.eggs.length, 0);
    const E = this.estab;
    E.alive = grp.length; E.gens = gens; E.den = f.den; E.food = clamp01(food / 100);
    const ok = grp.length >= 12 && gens >= 2 && f.den && food >= 45 && this.foodLog.length >= 60;
    if (ok && !E.ok) this.toast('ESTABLISHED: your kind has a foothold in Hollow River.');
    E.ok = ok; if (ok) f.established = true;
    void eggs;
    // quests: each pays its EP once per lineage
    if (this.opts.attract) return;
    const sp = this.opts.sp, have = (this.meta.quests[sp] ??= []);
    for (const q of QUESTS) {
      if (this.questsDone.has(q.id) || !q.done(f)) continue;
      this.questsDone.add(q.id);
      if (have.includes(q.id)) continue;
      have.push(q.id); this.meta.ep += q.ep; saveMeta(this.meta);
      this.toast(`Quest: ${q.name}. +${q.ep} EP`);
      sfx('ex-hatch', 1.4, 0.35);
    }
  }
  /** herds drift in from the valley's ends when the river's herds are thin (and in the dry season, toward the lake) */
  private migrants() {
    if (++this.migT < 40) return;
    this.migT = 0;
    const n = this.creatures.filter((c) => c.sp.id === 'lofthorn' && !c.dead).length;
    if (n >= 8) return;
    const z = this.rand.chance(0.5) ? 25 : 575, x = this.W.riverX(z) + this.rand.sign() * this.rand.range(30, 60);
    const g = this.nextGroup++, k = this.rand.int(4, 6);
    for (let i = 0; i < k; i++) { const c = this.spawn('lofthorn', x + this.rand.range(-8, 8), clamp(z + this.rand.range(-8, 8), 10, 590), { age: this.rand.range(0.28, 0.7), group: g }); c.leader = i === 0; c.home.set(this.W.riverX(300) + 50, 0, 300); }
  }

  // ------------------------------------------------------------------------------------------------ light, sky, sound
  private light() {
    const C = this.clock, S = this.sun, e = S.env, dl = C.daylight, a = (C.dayT - 0.25) * Math.PI * 2;
    // the sun rises in the east (+x), crosses to the south, sets in the west; the moon keys the night
    const sx = Math.cos(a), sy = Math.sin(a);
    e.sunSky.set(sx, sy, 0.38).normalize();
    if (sy > -0.02) S.dir.set(sx, Math.max(0.1, sy), 0.38).normalize(); else S.dir.set(-sx * 0.55, 0.72, -0.35).normalize();
    e.day = dl;
    S.overcast = (1 - C.dryK) * 0.18;
    S.setColors(PAL, Math.max(0.07, dl));
    if (dl < 0.5) S.light.color.lerp(MOON, 1 - dl * 2);
    e.golden = clamp01(1 - Math.abs(sy) * 3.5) * (sy > -0.1 ? 1 : 0);
    e.dust = C.dryK * 0.12 * dl; e.heat = C.dryK * 0.45 * dl;
    e.mist = (1 - C.dryK) * clamp01(1 - Math.abs(C.dayT - 0.27) * 12) * 0.6; e.mistY = 3;
    e.wet = (1 - C.dryK) * 0.25; e.dry = 0;
    this.W.U.uSky.value.copy(S.hemi.color).multiplyScalar(0.6 + 0.6 * dl);
    daylight.k = dl;
    setNight(1 - dl);
    S.follow(this.cam.tgt, this.cam.dist);
  }
  private camera3(dt: number) {
    const I = this.input, C = this.cam, P = this.player, W = this.W;
    const minD = P ? Math.max(6, P.length * 1.7) : 6;
    if (I.wheel && !this.paused && !this.skills) C.zoom = clamp(C.zoom * Math.pow(1.13, I.wheel), minD, 140);
    C.dist = damp(C.dist, C.zoom, 9, dt);
    if (I.buttons.has(1)) C.yaw -= (I.mx - this.lastMx) * 0.006;
    if (this.opts.attract) C.yaw += dt * 0.02;
    // the arrows turn the view up close and pan it in tactical zoom (edge scroll too)
    const pan = this.tactical ? C.dist * 0.9 * dt : 0;
    if (pan) {
      const fx = -Math.sin(C.yaw), fz = -Math.cos(C.yaw), rx = Math.cos(C.yaw), rz = -Math.sin(C.yaw);
      let px = (I.down('ArrowRight') ? 1 : 0) - (I.down('ArrowLeft') ? 1 : 0), pz = (I.down('ArrowUp') ? 1 : 0) - (I.down('ArrowDown') ? 1 : 0);
      if (I.overCanvas && !this.box) { if (I.mx < 6) px = -1; else if (I.mx > innerWidth - 7) px = 1; if (I.my < 6) pz = 1; else if (I.my > innerHeight - 7) pz = -1; }
      C.pan.x += (rx * px + fx * pz) * pan; C.pan.z += (rz * px + fz * pz) * pan;
    } else {
      if (I.down('ArrowLeft')) C.yaw += dt * 1.6; if (I.down('ArrowRight')) C.yaw -= dt * 1.6;
      C.pan.multiplyScalar(Math.exp(-dt * 4));
    }
    // the title's camera drifts with a herd
    if (!P && this.opts.attract) {
      const f = this.creatures.find((c) => c.leader && !c.dead && c.sp.id === 'lofthorn') ?? this.creatures.find((c) => !c.dead);
      if (f) { C.tgt.x = damp(C.tgt.x, f.pos.x - 12, 0.5, dt); C.tgt.z = damp(C.tgt.z, f.pos.z, 0.5, dt); C.tgt.y = damp(C.tgt.y, W.height(C.tgt.x, C.tgt.z) + 2, 1, dt); }
    }
    const base = P ? P.pos : C.tgt;
    const want = _w.set(clamp(base.x + C.pan.x, 0, 600), 0, clamp(base.z + C.pan.z, 0, 600));
    want.y = W.height(want.x, want.z) + (P ? P.height * 0.55 : 1);
    if (P) { C.tgt.x = damp(C.tgt.x, want.x, 9, dt); C.tgt.z = damp(C.tgt.z, want.z, 9, dt); C.tgt.y = damp(C.tgt.y, want.y, 6, dt); }
    const k = clamp01((C.dist - 6) / 134), pitch = lerp(0.6, 1.1, Math.sqrt(k));
    const cam = this.camera;
    cam.position.set(C.tgt.x + Math.sin(C.yaw) * Math.cos(pitch) * C.dist, C.tgt.y + Math.sin(pitch) * C.dist, C.tgt.z + Math.cos(C.yaw) * Math.cos(pitch) * C.dist);
    const gy = W.height(clamp(cam.position.x, 0, 600), clamp(cam.position.z, 0, 600)) + 1.2;
    if (cam.position.y < gy) cam.position.y = gy;
    cam.lookAt(C.tgt);
    if (C.shake > 0) { const s = C.shake * 0.25 * Math.min(1, C.dist / 15); cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; C.shake = Math.max(0, C.shake - dt * 2.5); }
    const near = clamp(C.dist * 0.025, 0.15, 2);
    if (Math.abs(near - cam.near) > 0.01) { cam.near = near; cam.updateProjectionMatrix(); }
  }
  render(post: Post, t: number) {
    if (!this.ready) return;
    this.post = post;
    const g = post.grade;
    if (!this.grade0) this.grade0 = { sat: g.sat, vig: g.vig };
    const s = this.senses.on;
    g.sat = lerp(this.grade0.sat, 0.12, s); g.vig = lerp(this.grade0.vig, Math.min(1, this.grade0.vig + 0.35), s);
    post.render(this.scene, this.camera, this.fx, t);
  }
  resize(w: number, h: number) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  dispose() {
    this.disposed = true;
    removeEventListener('beforeunload', this.onUnload);
    if (this.post && this.grade0) { this.post.grade.sat = this.grade0.sat; this.post.grade.vig = this.grade0.vig; }
    this.hud?.dispose(); this.hud = null;
    for (const c of this.creatures) c.body?.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
  }

  // ------------------------------------------------------------------------------------------------ the API the modules call
  spawn(spId: string, x: number, z: number, o: { age: number; group?: number; genome?: Genome; sex?: 'f' | 'm' }): Creature {
    const g = o.genome ?? baseGenome(spId, this.rand.int(1, 1e9));
    const c = new Creature(spId, g, o.age, o.sex ?? (this.rand.chance(0.5) ? 'f' : 'm'));
    c.group = o.group ?? 0;
    c.pos.set(x, this.W.height(x, z), z); c.home.set(x, 0, z);
    c.face = this.rand.range(-3, 3);
    c.syncSize();
    c.vit.energy = 55 + this.rand.range(0, 30); c.vit.hydration = 60 + this.rand.range(0, 30);
    this.creatures.push(c);
    void bodyFactory().then((f) => f(spId, g)).catch(() => placeholderBody(spId, g)).then((b) => {
      if (this.disposed || !this.creatures.includes(c)) { b.dispose(); return; }
      c.body = b; b.setAge(c.age); b.root.position.copy(c.pos); b.root.rotation.y = c.face;
      this.scene.add(b.root);
      if (c.dead) b.die();
    }).catch((e) => console.warn('[extant] body failed', spId, e));
    return c;
  }
  kill(c: Creature, cause: Cause | string, killer: Creature | null) {
    if (c.dead) return;
    c.dead = true; c.deadT = 0; c.killer = killer; c.want.set(0, 0, 0); c.sleeping = false;
    if (c.vit.alive) c.vit.die(cause as Cause);
    c.body?.die();
    this.feed.add(c, killer);
    const g = this.combat.grapple; if (g && (g.a === c || g.b === c)) this.combat.end();
    this.selected.delete(c);
    this.sound('ex-death', c.pos, Math.cbrt(c.mass / 60), 0.9);
    const P = this.player;
    if (killer && (killer.isPlayer || killer.group === 1) && c.group !== 1) this.facts.kills.push({ mass: c.mass, self: P?.mass ?? killer.mass, night: this.clock.night, sp: c.sp.id });
    if (killer) for (const o of this.creatures) if (!o.dead && o.sp.id === c.sp.id && o.dist(c) < 60) this.rel.note(o.id, killer.id, 'attacked', 0.5, this.clock.t);
    const why = String(c.vit.cause ?? cause);
    if (c.isPlayer) { this.over = { cause: why, t: 0 }; this.lying = false; this.toast(`You died: ${why}.`); }
    else if (c.group === 1) this.toast(`${c.sp.name} ${c.id.split('-')[1]} died: ${why}.`);
  }
  removeCreature(c: Creature) {
    const i = this.creatures.indexOf(c); if (i >= 0) this.creatures.splice(i, 1);
    this.selected.delete(c);
    if (c.body) { c.body.root.removeFromParent(); c.body.dispose(); c.body = null; }
  }
  sound(name: string, pos: THREE.Vector3, k = 1, v = 1) {
    const d = Math.hypot(pos.x - this.cam.tgt.x, pos.z - this.cam.tgt.z), fall = clamp01(1 - d / (120 + this.cam.dist));
    const vol = v * fall * fall * (1 - clamp01((this.cam.dist - 30) / 220) * 0.5);
    if (vol > 0.02 && !this.opts.attract) sfx(name, k, vol);
  }
  toast(msg: string) {
    if (this.opts.attract) return;
    const last = this.toasts[this.toasts.length - 1];
    if (last && last.msg === msg && last.t < 3) return;
    this.toasts.push({ msg, t: 0 }); if (this.toasts.length > 5) this.toasts.shift();
  }
  /** camera shake; the calmer-motion setting (ui/prefs.ts) damps it to a fifth */
  shake(k: number) { this.cam.shake = Math.max(this.cam.shake, k * (prefs.calm ? 0.2 : 1)); }

  // ------------------------------------------------------------------------------------------------ the end
  runEnd(): RunEnd {
    const P = this.player, sp = this.opts.sp;
    const grp = this.creatures.filter((c) => c.group === 1 && !c.dead);
    const eggs = this.brood.nests.reduce((s, n) => s + n.eggs.length, 0);
    const gs = grp.map((c) => c.g);
    const preds = this.creatures.filter((c) => !c.dead && (c.sp.role === 'predator' || c.sp.role === 'apex')).reduce((s, c) => s + (c.sp.role === 'apex' ? 3 : 1), 0);
    const input: CenturyInput = {
      sp, genome: gs.length ? meanGenome(gs) : P?.g ?? baseGenome(sp, 1), seed: this.opts.seed,
      pop: grp.length + eggs * 0.5, adults: grp.filter((c) => c.adult).length, diversity: gs.length > 1 ? diversity(gs) : 0,
      cells: this.cells.size, den: this.facts.den, food: this.estab.food, established: this.facts.established, predators: clamp01(preds / 8),
    };
    return { input, sp, gen: Number(P?.g.gen ?? 1), cause: this.over?.cause ?? 'unknown', minutes: this.elapsed / 60, genomes: gs, year: this.opts.year ?? 0 };
  }
  /** the QA hook and the pause menu: end the life now */
  die(cause: Cause = 'predation') { const P = this.player; if (P && !P.dead) { P.vit.die(cause); this.kill(P, cause, null); } }
  /** stage helpers the HUD reads */
  get time() { return this.clock.clock(); }
  wrap(a: number) { return wrapA(a); }
}

/** a body from the run's own factory (the creatures team's createBody, else the placeholder), for the UI's specimen
 *  plates, portraits and turntables (ui/specimen.ts); the caller disposes it */
export function specimenBody(spId: string, g: Genome): ReturnType<BodyFactory> {
  return bodyFactory().then((f) => f(spId, g)).catch(() => placeholderBody(spId, g));
}
