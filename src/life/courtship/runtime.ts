// Courtship performed: one of a pair displays (the fitter one), the other watches and chooses. The display's moves run
// on a clock (update); in the wild the AI's 'mate' state hands each partner's footwork to step() (approach, circling,
// strutting side by side, mirrored sidesteps, fetching a gift); in a Breeding Pen they display where they stand. Poses
// go on top of the animator's (bows, head up to sing, jaw, tail and ears raised, a chest pushed out, hops, sways),
// colours on the creature's flash and glow, and creature-art's flare morph and pattern emissive once the meshes have
// them (display.ts). Songs are recorded calls.
//
// A display that pleases the partner (its moves done well by a fit animal, in season, against the partner's
// choosiness) wins: in the wild the partner conceives and the litter joins the herd (World.breed); a refusal sends the
// partner away and the suitor tries again later. In a pen, penGate() runs a display before the ranch conceives: a won
// display lifts the odds of conception from PEN_ODDS.base to base + display.
//
// API: C.step(c, mate, dt) (ai 'mate', true while it drives), C.courting(c) (ai keepGoing), C.update(dt),
//      C.begin(a, b, { pen }) (scripted, QA), C.penGate(a, b) -> 'none' | 'wait' | 'won' | 'lost', C.pairOf(c), C.on(fn)
import * as THREE from 'three';
import type { Creature } from '../../game/creature';
import { Emote } from '../../game/creature';
import { displayFor, moveTime, displayTime, type Display, type Move } from './defs';
import { setFlare, setGlow } from './display';
import { socketPos, centre } from '../abilities/fx';
import { play } from '../abilities/sounds';
import type { FaunaHost } from '../abilities/host';

export const PEN_ODDS = { base: 0.55, display: 0.4 };
export interface Pair {
  a: Creature; b: Creature; disp: Display; pen: boolean;
  i: number; t: number; mt: number; started: boolean;
  /** world time it began (a pen display ends on the world's clock, so a colony stepped without frames still breeds) */
  t0: number;
  /** quality points earned so far and the moves scored */
  q: number; n: number;
  done: 'won' | 'lost' | null; doneT: number;
  gift: { x: number; z: number; mesh: THREE.Object3D | null; phase: 'seek' | 'pick' | 'bring' | 'lay' | 'none'; plant: number; t: number } | null;
  /** song notes played, drum beats done in this move */
  beats: number;
  side: number;
}
export interface CourtEvent { a: Creature; b: Creature; result: 'won' | 'lost'; display: string; pen: boolean; quality: number }

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Courtship {
  private pairs = new Map<Creature, Pair>();
  private list: Pair[] = [];
  private gifts: { mesh: THREE.Object3D; t: number }[] = [];
  private penCd = new Map<string, number>();
  private listeners: ((e: CourtEvent) => void)[] = [];
  readonly log: { display: string; result: string; pen: boolean; t: number; a: number; b: number }[] = [];
  constructor(readonly host: FaunaHost) {}
  get now() { return this.host.world.time; }
  on(fn: (e: CourtEvent) => void) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  pairOf(c: Creature) { return this.pairs.get(c) ?? null; }
  /** the move being performed by a pair now */
  moveOf(p: Pair): Move | null { return p.disp.moves[p.i] ?? null; }

  begin(a: Creature, b: Creature, o: { pen?: boolean } = {}): Pair {
    this.end(a); this.end(b);
    // the fitter one displays
    const fit = (c: Creature) => c.energy + c.hp / c.maxHp + c.mass * 0.001;
    const [x, y] = fit(a) >= fit(b) ? [a, b] : [b, a];
    const p: Pair = { a: x, b: y, disp: displayFor(x.sp.design as unknown as Parameters<typeof displayFor>[0]), pen: !!o.pen, i: 0, t: 0, mt: 0, started: false, t0: this.now, q: 0, n: 0, done: null, doneT: 0, gift: null, beats: 0, side: Math.random() < 0.5 ? -1 : 1 };
    if (p.pen) p.disp = { ...p.disp, moves: p.disp.moves.filter((m) => m.k !== 'approach') };
    this.pairs.set(x, p); this.pairs.set(y, p); this.list.push(p);
    return p;
  }
  private end(c: Creature) {
    const p = this.pairs.get(c); if (!p) return;
    this.pairs.delete(p.a); this.pairs.delete(p.b);
    this.list = this.list.filter((x) => x !== p);
    for (const k of [p.a, p.b]) { k.mesh.rotation.z = 0; setFlare(k, 0); setGlow(k, null); }
    if (p.gift?.mesh && p.gift.phase !== 'none') { if (p.gift.phase === 'bring') p.gift.mesh.removeFromParent(); }
  }
  /** ai keepGoing: while a display runs the pair stays in 'mate' (undefined: not ours, the AI decides) */
  courting(c: Creature): boolean | undefined {
    const p = this.pairs.get(c);
    if (!p || p.pen) return undefined;
    return !p.done || this.now - p.doneT < 0.2;
  }

  // ------------------------------------------------------------------------------------------ the wild: footwork
  /** called each frame for each partner in the AI's 'mate' state; true while the courtship drives it */
  step(c: Creature, m: Creature, dt: number): boolean {
    let p = this.pairs.get(c);
    if (!p) {
      if (c.faction !== 'wild' || m.faction !== 'wild') return false;
      p = this.begin(c, m);
    }
    if (p.done) return true;
    const perf = p.a === c, o = perf ? p.b : p.a, W = this.host.world;
    const mv = this.moveOf(p);
    const d = Math.hypot(o.x - c.x, o.z - c.z), want = 1.1 + c.radius + o.radius;
    if (!perf) {
      // the watcher faces the suitor; it walks beside a strutter and mirrors a mirror dance
      if (mv?.k === 'dance' && (mv.style === 'strut' || mv.style === 'mirror' || mv.style === 'sway') && p.started) return this.dancePartner(p, c, o, mv.style, dt);
      c.vx *= 0.8; c.vz *= 0.8; c.face(o.x, o.z, dt);
      return true;
    }
    if (!mv) { c.vx *= 0.8; c.vz *= 0.8; return true; }
    switch (mv.k) {
      case 'approach': {
        if (d > want) { c.face(o.x, o.z, dt); c.steer(W, o.x, o.z, 0.32, dt); } else { c.vx *= 0.7; c.vz *= 0.7; c.face(o.x, o.z, dt); }
        break;
      }
      case 'dance': {
        const T = p.mt;
        if (mv.style === 'circle') {
          const ang = Math.atan2(c.x - o.x, c.z - o.z) + dt * 1.4 * p.side, r = want + 0.3;
          c.steer(W, o.x + Math.sin(ang) * r, o.z + Math.cos(ang) * r, 0.3, dt);
        } else if (mv.style === 'strut') return this.dancePartner(p, c, o, 'strut', dt);
        else if (mv.style === 'mirror') return this.dancePartner(p, c, o, 'mirror', dt);
        else if (mv.style === 'spin') { c.vx *= 0.7; c.vz *= 0.7; c.yaw += dt * 5 * p.side; }
        else { c.vx *= 0.7; c.vz *= 0.7; c.face(o.x, o.z, dt); if (mv.style === 'hop' && d > want + 0.6) c.steer(W, o.x, o.z, 0.15, dt); }
        void T;
        break;
      }
      case 'gift': this.fetchGift(p, c, o, dt); break;
      default: c.vx *= 0.75; c.vz *= 0.75; c.face(o.x, o.z, dt);
    }
    return true;
  }
  /** strut: both walk slowly side by side, heads high; mirror: face to face, sidestepping together */
  private dancePartner(p: Pair, c: Creature, o: Creature, style: string, dt: number) {
    const W = this.host.world, perf = c === p.a;
    if (style === 'strut') {
      // the pair walk along a line, the suitor half a body ahead on the outside
      const hx = Math.sin(p.b.yaw), hz = Math.cos(p.b.yaw);
      if (perf) { const sx = -hz * p.side, sz = hx * p.side, gx = p.b.x + sx * (c.radius + p.b.radius + 0.5) + hx * 0.8, gz = p.b.z + sz * (c.radius + p.b.radius + 0.5) + hz * 0.8; c.steer(W, gx + hx, gz + hz, 0.2, dt); }
      else { c.steer(W, c.x + hx * 2, c.z + hz * 2, 0.16, dt); }
      return true;
    }
    if (style === 'mirror') {
      const d = Math.hypot(o.x - c.x, o.z - c.z) || 1, px = -(o.z - c.z) / d, pz = (o.x - c.x) / d;
      const s = Math.sin(p.mt * 2.2) * (perf ? 1 : -1) * p.side;
      c.face(o.x, o.z, dt);
      c.steer(W, c.x + px * s * 2, c.z + pz * s * 2, 0.14, dt);
      return true;
    }
    c.vx *= 0.8; c.vz *= 0.8; c.face(o.x, o.z, dt);
    return true;
  }
  /** fetch a gift: to the nearest plant, pick a sprig, carry it back in the mouth, lay it at the partner's feet */
  private fetchGift(p: Pair, c: Creature, o: Creature, dt: number) {
    const W = this.host.world, F = W.flora;
    const g = p.gift ??= { x: c.x, z: c.z, mesh: null, phase: 'seek', plant: -1, t: 0 };
    g.t += dt;
    if (g.phase === 'seek') {
      if (g.plant < 0) {
        let best = -1, bd = 1e9;
        F.near(c.x, c.z, 10, (i, d2) => { if (d2 < bd && F.bio[i] > 0.1) { bd = d2; best = i; } });
        g.plant = best;
        if (best < 0) { g.phase = 'bring'; g.mesh = this.giftMesh(c, false); }
        else { g.x = F.x[best]; g.z = F.z[best]; }
      }
      if (g.plant >= 0) { const d = Math.hypot(g.x - c.x, g.z - c.z); if (d > c.radius + 0.5) c.steer(W, g.x, g.z, 0.35, dt); else { g.phase = 'pick'; g.t = 0; } }
    } else if (g.phase === 'pick') {
      c.vx *= 0.6; c.vz *= 0.6; c.face(g.x, g.z, dt);
      if (g.t > 0.9) { g.phase = 'bring'; g.mesh = this.giftMesh(c, true); play('ab-twig', 2.2, this.host.audible(c.x, c.z) * 0.4); }
    } else if (g.phase === 'bring') {
      const d = Math.hypot(o.x - c.x, o.z - c.z);
      if (d > 1.1 + c.radius + o.radius) { c.face(o.x, o.z, dt); c.steer(W, o.x, o.z, 0.3, dt); }
      else { g.phase = 'lay'; g.t = 0; }
    } else if (g.phase === 'lay') {
      c.vx *= 0.6; c.vz *= 0.6; c.face(o.x, o.z, dt);
      if (g.t > 0.6 && g.mesh) {
        const m = g.mesh; m.removeFromParent();
        const x = (c.x + o.x) / 2, z = (c.z + o.z) / 2;
        m.position.set(x, W.region.heightAt(x, z) + 0.03, z); m.rotation.set(0, Math.random() * 6, 0); m.scale.setScalar(Math.max(0.6, c.size * 0.5));
        W.scene.add(m); this.gifts.push({ mesh: m, t: 0 });
        g.phase = 'none';
      }
    }
  }
  /** a sprig of the plant it picked (leaves and two berries in the region's colours) or a pebble */
  private giftMesh(c: Creature, plant: boolean): THREE.Object3D {
    const pal = this.host.world.region.pal, pos: number[] = [], col: number[] = [], C = new THREE.Color();
    const tri = (a: number[], b: number[], d: number[], hex: number) => { pos.push(...a, ...b, ...d); C.set(hex); for (let i = 0; i < 3; i++) col.push(C.r, C.g, C.b); };
    if (plant) {
      const leaf = pal.foliage[0] ?? 0x4a7a3a, leaf2 = pal.foliage[1] ?? leaf, berry = pal.bloom[0] ?? 0xc84a4a;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, l = 0.09 + (i % 2) * 0.03, w = 0.025;
        const ca = Math.cos(a), sa = Math.sin(a), tx = ca * l, tz = sa * l, px = -sa * w, pz = ca * w;
        tri([0, 0.02, 0], [tx * 0.5 + px, 0.04, tz * 0.5 + pz], [tx, 0.03 + (i % 3) * 0.01, tz], i % 2 ? leaf : leaf2);
        tri([0, 0.02, 0], [tx, 0.03 + (i % 3) * 0.01, tz], [tx * 0.5 - px, 0.035, tz * 0.5 - pz], i % 2 ? leaf2 : leaf);
      }
      for (const [bx, bz] of [[0.02, 0.01], [-0.015, 0.02]]) for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2, r = 0.014; tri([bx, 0.05, bz], [bx + Math.cos(a) * r, 0.035, bz + Math.sin(a) * r], [bx + Math.cos(a + 1.57) * r, 0.035, bz + Math.sin(a + 1.57) * r], berry); }
    } else {
      const rock = pal.rock, n = 7;
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, a2 = ((k + 1) / n) * Math.PI * 2, r = 0.035 + (k % 2) * 0.006; tri([0, 0.045, 0], [Math.cos(a) * r, 0.015, Math.sin(a) * r], [Math.cos(a2) * r, 0.015, Math.sin(a2) * r], k % 2 ? rock : pal.basalt); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    m.castShadow = true;
    // carried in the mouth: a child of the creature, re-placed each frame at the mouth socket (update)
    this.host.world.scene.add(m);
    (m.userData as { carry?: Creature }).carry = c;
    return m;
  }

  // ------------------------------------------------------------------------------------------ the pen gate
  /** a Breeding Pen pairing: a display first; then the ranch conceives on 'won' (the odds already rolled) */
  penGate(a: Creature | null | undefined, b: Creature | null | undefined): 'none' | 'wait' | 'won' | 'lost' {
    if (!a || !b || a.dead || b.dead) return 'none';
    const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
    const p = this.pairs.get(a);
    if (p && p.pen && (p.b === b || p.a === b)) {
      if (!p.done && this.now - p.t0 < displayTime(p.disp)) return 'wait';
      if (!p.done) this.finish(p);
      const won = p.done === 'won';
      const odds = PEN_ODDS.base + (won ? PEN_ODDS.display : 0);
      this.end(a);
      const ok = Math.random() < odds;
      if (!ok) this.penCd.set(key, this.now + 25);
      return ok ? 'won' : 'lost';
    }
    if ((this.penCd.get(key) ?? 0) > this.now) return 'wait';
    this.begin(a, b, { pen: true });
    return 'wait';
  }

  // ------------------------------------------------------------------------------------------ the clock and the poses
  update(dt: number) {
    for (const p of [...this.list]) {
      const { a, b } = p;
      if (a.dead || b.dead || (!p.pen && (a.mind !== 'mate' || b.mind !== 'mate') && !p.done)) { this.end(a); continue; }
      if (p.done) { if (this.now - p.doneT > (p.pen ? 30 : 1)) this.end(a); this.pose(p, dt); continue; }
      // a pen display ends on the world's clock (penGate); its moves play round until then
      if (p.pen && p.i >= p.disp.moves.length) { p.i = 0; p.mt = 0; p.beats = 0; }
      const mv = this.moveOf(p);
      if (!mv) { this.finish(p); continue; }
      // the approach ends on arrival (or gives up); the gift when it is laid
      if (mv.k === 'approach') {
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        p.mt += dt;
        if (d <= 1.4 + a.radius + b.radius || p.mt > 12 || p.pen) this.next(p, 0.8);
      } else if (mv.k === 'gift' && !p.pen) {
        p.mt += dt; p.started = true;
        if (p.gift?.phase === 'none' || p.mt > 14) this.next(p, p.gift?.phase === 'none' ? 1 : 0.3);
      } else {
        p.started = true; p.mt += dt;
        this.beat(p, mv);
        if (p.mt >= moveTime(mv)) this.next(p, this.quality(p, mv));
      }
      this.pose(p, dt);
    }
    // gifts fade after a while; a carried one rides at the mouth
    for (const g of this.gifts) g.t += dt;
    for (const g of this.gifts.filter((x) => x.t > 40)) g.mesh.removeFromParent();
    this.gifts = this.gifts.filter((x) => x.t <= 40);
    for (const p of this.list) {
      const m = p.gift?.mesh;
      if (m && p.gift!.phase === 'bring' || m && p.gift!.phase === 'lay') { const at = socketPos(p.a, 'mouth', _v); m!.position.copy(at).y -= 0.03; m!.rotation.y = p.a.yaw; m!.scale.setScalar(Math.max(0.6, p.a.size * 0.5)); }
    }
  }
  private next(p: Pair, q: number) { p.q += q; p.n++; p.i++; p.mt = 0; p.beats = 0; }
  /** how well a move went: the suitor's condition, a little luck */
  private quality(p: Pair, mv: Move): number {
    const a = p.a, fit = Math.min(1, a.energy * 0.6 + (a.hp / a.maxHp) * 0.4);
    let q = 0.45 + fit * 0.4 + rnd(-0.15, 0.2);
    if (mv.k === 'song' || mv.k === 'flash') q += 0.05;
    return Math.max(0, Math.min(1, q));
  }
  private finish(p: Pair) {
    const W = this.host.world, eco = (W as unknown as { eco?: { sfx?: { mate?: number } } }).eco;
    const season = p.pen ? 0 : (eco?.sfx?.mate ?? 0);
    const qual = p.n ? p.q / p.n : this.quality(p, { k: 'bow', n: 1 });
    const won = qual * (1 + season * 0.5) + rnd(-0.1, 0.18) > p.disp.choosy + (season < 0 ? 0.25 : 0);
    p.done = won ? 'won' : 'lost'; p.doneT = this.now;
    const { a, b } = p;
    if (!p.pen) {
      if (won) {
        // the watcher carries the litter; the young are born into the herd (World.breed when the pregnancy ends)
        b.preg = b.st.gestation; b.breedCD = a.breedCD = b.st.gestation * 1.4 + 50 + Math.random() * 40;
        b.emote = a.emote = Emote.LOVE; b.emoteT = a.emoteT = 2.5;
        const h = centre(b, _v);
        this.host.fx.burst(h.x, h.y + b.size * 0.4, h.z, 10, 0xff9ac0, { glow: true, speed: 0.6, up: 1.2, size: 2, life: 1.1, grav: -0.3 });
      } else {
        // a refusal: the watcher turns and walks off; the suitor will try again in a while
        a.breedCD = 20 + Math.random() * 25; b.breedCD = 10 + Math.random() * 10;
        const ang = Math.atan2(b.x - a.x, b.z - a.z);
        b.mind = 'wander'; b.goalX = b.x + Math.sin(ang) * 6; b.goalZ = b.z + Math.cos(ang) * 6; b.path = null;
        a.emote = Emote.TIRED; a.emoteT = 2;
      }
      a.mind = 'idle'; a.actT = 0; a.mate = 0;
      if (won) { b.mind = 'idle'; b.actT = 0; } b.mate = 0;
    }
    const ev: CourtEvent = { a, b, result: p.done, display: p.disp.name, pen: p.pen, quality: qual };
    this.log.push({ display: p.disp.name, result: p.done, pen: p.pen, t: this.now, a: a.id, b: b.id });
    if (this.log.length > 100) this.log.shift();
    for (const f of this.listeners) f(ev);
    this.host.emit?.('fauna-courtship', { a: a.id, b: b.id, result: p.done, display: p.disp.name, pen: p.pen });
  }
  /** the sounds and the beats of a move (songs, drums, rattles) */
  private beat(p: Pair, mv: Move) {
    const a = p.a, vol = this.host.audible(a.x, a.z), k = Math.max(0.5, Math.min(2, a.size));
    if (mv.k === 'song') {
      const due = Math.floor(p.mt / mv.gap);
      if (p.beats <= due && p.beats < mv.n) { p.beats++; play(mv.snd, k * (mv.k2 ?? 1), vol * 0.9); }
    } else if (mv.k === 'drum') {
      const due = Math.floor(p.mt / 0.28);
      if (p.beats <= due && p.beats < mv.n) {
        p.beats++; play('ab-thud', 2.6 / Math.max(0.5, a.size), vol * 0.45);
        const f = socketPos(a, 'feet', _v);
        this.host.fx.burst(f.x, this.host.world.region.heightAt(f.x, f.z) + 0.03, f.z, 5, this.host.world.region.pal.soil, { speed: 0.8, up: 0.6, size: 3, life: 0.6, grav: 4 });
      }
    } else if (mv.k === 'rattle' && p.beats === 0) { p.beats = 1; play(a.sp.design.beast === 'lancehorn' ? 'ab-quill' : 'court-rattle', k, vol * 0.8); }
    else if (mv.k === 'dance' && mv.style === 'hop') { const due = Math.floor(p.mt / 0.55); if (p.beats <= due) { p.beats++; if (p.beats > 1) play('wing-flap', 1.4, vol * 0.25); } }
  }
  /** the display's poses and colours, on top of the animator's (run after the world's animation, before the frame) */
  private pose(p: Pair, dt: number) {
    const mv = p.done ? null : this.moveOf(p), T = p.mt;
    const a = p.a, b = p.b;
    let bow = 0, up = 0, jaw = 0, flare = 0, hop = 0, roll = 0, sway = 0, tail = 0;
    const env = (dur: number) => Math.min(1, T / 0.35, Math.max(0, (dur - T) / 0.35));
    if (mv) switch (mv.k) {
      case 'bow': { const per = mv.quick ? 0.42 : 1.1, ph = (T % per) / per; bow = Math.sin(ph * Math.PI) * (mv.quick ? 0.55 : 1); if (mv.quick) hop = Math.sin(ph * Math.PI) * 0.05 * a.size; break; }
      case 'flare': flare = env(mv.dur); up = flare * 0.4; tail = flare; break;
      case 'flash': {
        const k = env(mv.dur), on = 0.5 + 0.5 * Math.sin(T * mv.hz * Math.PI * 2);
        a.fx.flashCol.value.setHex(mv.col); a.fx.flash.value = Math.max(a.fx.flash.value, (0.25 + on * 0.5) * k);
        flare = 0.4 * k; tail = 0.4 * k;
        // photophores: the painted markings pulse (creature-art's glow channel), motes light along the body
        if (mv.glow) { setGlow(a, (0.3 + on * 2.2) * k); if (Math.random() < dt * 40 * on) this.spot(a, mv.col); }
        break;
      }
      case 'song': { const ph = (T % mv.gap) / mv.gap; up = 0.9 * env(moveTime(mv)); jaw = ph < 0.55 ? Math.sin(ph / 0.55 * Math.PI) : 0; flare = 0.3 * up; break; }
      case 'drum': { const ph = (T % 0.28) / 0.28; hop = -Math.abs(Math.sin(ph * Math.PI)) * 0.05 * a.size; up = 0.3; flare = 0.5; break; }
      case 'rattle': flare = env(mv.dur); tail = flare; roll = Math.sin(T * 38) * 0.05 * flare; break;
      case 'gift': if (p.gift?.phase === 'pick' || p.gift?.phase === 'lay') bow = 1; else up = 0.2; break;
      case 'dance': {
        const k = env(mv.dur);
        if (mv.style === 'hop') { const ph = (T % 0.55) / 0.55; hop = Math.sin(ph * Math.PI) * 0.22 * Math.max(0.5, a.size) * k; up = 0.6 * k; flare = 0.5 * k; }
        else if (mv.style === 'sway') { sway = Math.sin(T * 2.4) * 0.45 * k; roll = Math.sin(T * 2.4) * 0.06 * k; up = 0.5 * k; }
        else if (mv.style === 'strut') { up = 0.8 * k; flare = 0.7 * k; tail = 0.6 * k; }
        else if (mv.style === 'wave') { const s = Math.sin(T * 6); up = 0.3 + 0.35 * s * k; jaw = Math.max(0, s) * 0.8 * k; roll = s * 0.04 * k; flare = 0.4 * k; }
        else if (mv.style === 'mirror') { sway = Math.sin(T * 2.2) * 0.25 * k; up = 0.4 * k; }
        else { up = 0.3 * k; flare = 0.3 * k; }
        break;
      }
    }
    if (!(mv?.k === 'flash' && mv.glow)) setGlow(a, null);
    this.apply(a, bow, up, jaw, flare, hop, roll, sway, tail);
    // the watcher: head up, watching; it mirrors a mirror or sway dance; after a win both stand close, heads low
    const wk = mv?.k === 'dance' && (mv.style === 'mirror' || mv.style === 'sway') ? 1 : 0;
    if (p.done === 'won') { this.apply(a, 0.3, 0, 0, 0, 0, 0, 0, 0); this.apply(b, 0.3, 0, 0, 0, 0, 0, 0, 0); }
    else this.apply(b, 0, 0.35, 0, 0, 0, wk ? -roll : 0, wk ? -sway : 0, 0);
  }
  /** a bioluminescent spot lighting at a random point along the body */
  private spot(c: Creature, col: number) {
    const rig = c.anim.rig, B = c.anim.bones;
    const pool = [...rig.spine, ...rig.tail, ...rig.neck, ...rig.legs.map((l) => l.bones[0])].filter((i) => i >= 0 && B[i]);
    if (!pool.length) return;
    B[pool[Math.floor(Math.random() * pool.length)]].getWorldPosition(_v);
    const s = c.size * 0.12;
    this.host.fx.burst(_v.x + rnd(-s, s), _v.y + rnd(0, s), _v.z + rnd(-s, s), 1, col, { glow: true, speed: 0.05, up: 0.05, size: 2.2, life: 0.45, grav: 0 });
  }
  private apply(c: Creature, bow: number, up: number, jaw: number, flare: number, hop: number, roll: number, sway: number, tail: number) {
    if (!c.mesh.visible) return;
    const rig = c.anim.rig, B = c.anim.bones;
    const rot = (i: number, x: number, y: number, z: number) => { if (i >= 0 && B[i]) B[i].quaternion.multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ'))); };
    const nn = Math.max(1, rig.neck.length);
    for (const n of rig.neck) rot(n, (bow * 0.55 - up * 0.32) / nn * 1.6, sway / nn, 0);
    rot(rig.head, bow * 0.35 - up * 0.2, sway * 0.3, 0);
    if (rig.jaw >= 0) rot(rig.jaw, jaw * 0.5, 0, 0);
    rig.tail.forEach((t, i) => rot(t, -tail * (i ? 0.12 : 0.4), Math.sin(this.now * 9 + i) * tail * 0.05, 0));
    rig.ears.forEach((e) => rot(e, flare * 0.5, 0, 0));
    if (rig.spine.length > 1) rot(rig.spine[1], -flare * 0.08 + bow * 0.1, 0, 0);
    for (const w of rig.wings) rot(w, 0, 0, flare * 0.25);
    setFlare(c, flare);
    c.mesh.position.y += hop;
    c.mesh.rotation.z = roll;
  }
}
