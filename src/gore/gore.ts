// GORE (V9 LEAD DECISIONS, GORE): the game's blood, wounds, severed parts and gibs, realistic and grim. One per game
// (combat/system.ts makes it and plugs it in everywhere: the fauna abilities' setGore hook, the old death hooks, the
// rogue episodes' blows all land here). It implements life/abilities/host.ts GoreApi:
//   splat(x, z, size, col, o?)          a decal on the ground in any fluid's colour (blood, venom, oil, glue)
//   hit(c, dir, dmg, o?)                a blow: a wound on the sculpted mesh where it struck, droplets thrown out of
//                                       it and along the blow (decals where they land, on walls too), bleeding after
//   wound(c, dur, rate)                 keep it bleeding: drips from its wounds as it walks (a trail)
//   gib(x, y, z, kind, col, size, o?)   a piece torn out of the nearest body there (its own mesh), or chips for rock
//   sever(c, dir, which?)               cut a leg, the tail or the head off: a piece of the real mesh with a wound cap,
//                                       the stump open and pumping
//   burstSelf(c, dir, power)            a self-detonation: the belly torn out in gibs, two limbs off, a husk left
// plus die(c, dir, overkill) for a death (a burst, the bleed-out pool spreading under the body, severing or tearing
// apart on overkill). settings.gore: 'on' everything, 'reduced' a few dark specks and stains only (no wounds,
// severing or gibs), 'off' no blood at all. Body pieces are physics bodies (budgeted: old gibs rot into the ground);
// severed limbs and the corpses themselves stay until they are butchered (gore/corpses.ts).
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import type { GoreApi, GibKind } from '../life/abilities/host';
import { G, type PBody, type PhysicsWorld } from '../physics/world';
import { BloodDecals, Cell } from './decals';
import { Spray, type Land } from './spray';
import { WoundSkin, subtree } from './wounds';
import { cutPiece, disposePiece, type Piece } from './pieces';
import { fluidOf, goreLevel, BLOOD, type Fluid } from './fluids';
import { registerGoreSounds, goreSfx } from './sounds';
import { onSettings } from '../settings';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion();

export interface LivePiece { p: Piece; body: PBody | null; c: Creature | null; limb: boolean; born: number; bleed: number; dripT: number; rot: number; f: Fluid; landed: number; harvested: boolean }
interface Bleeder { c: Creature; t: number; dur: number; rate: number; acc: number }
interface Fountain { c: Creature; bone: number; t: number; dur: number; f: Fluid; dir: THREE.Vector3 }
interface Pending { at: number; fn: () => void }

/** live body pieces at most (gibs past it rot away first; limbs wait to be butchered) */
export const PIECE_CAP = 40;

export class Gore implements GoreApi {
  readonly decals: BloodDecals;
  readonly spray: Spray;
  readonly pieces: LivePiece[] = [];
  private skins = new Map<Creature, WoundSkin>();
  private bleeders: Bleeder[] = [];
  private fountains: Fountain[] = [];
  private pending: Pending[] = [];
  /** the shader clock (world time, seconds) the wounds and decals dry by */
  readonly now = { value: 0 };
  private P: PhysicsWorld | null = null;
  private offSettings: () => void;
  /** QA counts */
  readonly stats = { hits: 0, drops: 0, decals: 0, severed: 0, gibs: 0, ms: 0 };
  constructor(readonly g: Game) {
    registerGoreSounds();
    const scene = g.world.scene, R = g.region, N = R.N;
    const gy = (x: number, z: number) => R.heightAt(Math.max(0, Math.min(N - 0.01, x)), Math.max(0, Math.min(N - 0.01, z)));
    this.decals = new BloodDecals(scene);
    this.spray = new Spray(scene, gy);
    this.spray.onLand = (l) => this.land(l);
    this.offSettings = onSettings((s, ch) => { if (ch.includes('gore') && s.gore === 'off') this.clearBlood(); });
  }
  /** physics up: pieces become rigid bodies, heavy drops can hit walls */
  setPhysics(P: PhysicsWorld) {
    this.P = P;
    this.spray.wallRay = (p, v, max) => { const h = P.raycast(p, v, max, { only: G.STATIC | G.TRUNK | G.DEBRIS }); return h && !h.terrain ? { p: h.point, n: h.normal, dist: h.dist } : null; };
    for (const k of ['gore-limb', 'gore-gib']) P.onContact(k, (c) => {
      if (!c.started || c.speed < 1.2 || !c.self) return;
      const lp = this.pieces.find((x) => x.body === c.self); if (!lp) return;
      lp.landed++;
      if (goreLevel() !== 'off' && lp.landed < 4) this.mark(c.point.x, c.point.z, Math.min(0.5, 0.12 + lp.p.size * 0.35), lp.f, Cell.SPATTER_A + (lp.landed % 3), Math.atan2(-(c.self.vPrev.z), c.self.vPrev.x), 1.2);
      goreSfx(c.speed > 3 ? 'gore-splat' : 'gore-squelch', Math.max(0.6, lp.p.size * 2), this.vol(c.point.x, c.point.z) * Math.min(1, c.speed / 4));
    });
  }
  private vol(x: number, z: number) { try { return this.g.audible(x, z); } catch { return 0.5; } }
  private gy(x: number, z: number) { const R = this.g.region, N = R.N; return R.heightAt(Math.max(0, Math.min(N - 0.01, x)), Math.max(0, Math.min(N - 0.01, z))); }
  private groundN(x: number, z: number, out: THREE.Vector3) { const e = 0.35; return out.set(this.gy(x - e, z) - this.gy(x + e, z), 2 * e, this.gy(x, z - e) - this.gy(x, z + e)).normalize(); }
  skinOf(c: Creature, make = true): WoundSkin | null {
    let s = this.skins.get(c);
    if (!s && make && c.sp.model.real) { s = new WoundSkin(c, fluidOf(c)); this.skins.set(c, s); }
    return s ?? null;
  }
  /** a body's world point at the torso, on the side toward dir (where a blow from -dir lands) */
  private strikePoint(c: Creature, dir: THREE.Vector3, out: THREE.Vector3) {
    const h = c.sp.pheno.height * c.growth, r = c.radius;
    return out.set(c.x - dir.x * r * 0.55, c.y + c.air + h * rnd(0.42, 0.68), c.z - dir.z * r * 0.55);
  }

  // ------------------------------------------------------------------ decals
  /** a decal on the ground at (x, z) */
  mark(x: number, z: number, size: number, f: Fluid, cell: number, rot?: number, stretch?: number, grow?: number, cols?: { wet?: number; deep?: number; dry?: number }) {
    const R = this.g.region;
    if (x < 0.5 || z < 0.5 || x > R.N - 0.5 || z > R.N - 0.5 || R.isWater(x, z)) return;
    const red = goreLevel() === 'reduced';
    const k = red ? 0.6 : 1;
    this.decals.add(_v.set(x, this.gy(x, z), z), this.groundN(x, z, _n), size * k, f, { cell, rot, stretch, grow, wet: red ? f.dry : cols?.wet, deep: red ? f.dry : cols?.deep, dry: cols?.dry }, this.now.value);
    this.stats.decals++;
  }
  /** GoreApi: a decal in any colour (the old cells: 0-3 pools, 4-6 streaks, 7 drips) */
  splat(x: number, z: number, size: number, col: number, o: { cell?: number; rot?: number; grow?: number; stretch?: number; life?: number } = {}) {
    if (goreLevel() === 'off') return null;
    const cl = o.cell ?? 0, cell = cl < 2 ? Cell.POOL_A : cl < 4 ? Cell.POOL_B : cl < 7 ? Cell.SPATTER_A + (cl - 4) : Cell.SPECKS;
    const blood = col === BLOOD.wet || ((col >> 16) & 255) > 2.2 * ((col >> 8) & 255) && ((col >> 16) & 255) > 60;
    const c = new THREE.Color(col), deep = c.clone().multiplyScalar(0.45).getHex(), dry = c.clone().multiplyScalar(0.38).lerp(new THREE.Color(0x231a14), 0.35).getHex();
    this.mark(x, z, size, BLOOD, cell, o.rot, o.stretch, o.grow ? o.grow * 8 : 0, blood ? undefined : { wet: col, deep, dry });
    return null;
  }
  /** a drop came down */
  private land(l: Land) {
    if (goreLevel() === 'off') return;
    this.stats.drops++;
    const red = goreLevel() === 'reduced';
    if (l.wall) {
      this.decals.add(l.p, l.wall, Math.min(0.7, l.size * 14), l.f, { cell: Cell.WALL, wet: red ? l.f.dry : undefined, deep: red ? l.f.dry : undefined }, this.now.value);
      return;
    }
    const hs = Math.hypot(l.v.x, l.v.z), rot = Math.atan2(-l.v.z, l.v.x);
    if (l.size < 0.009) { if (Math.random() < 0.35) this.mark(l.p.x, l.p.z, rnd(0.08, 0.16), l.f, Cell.SPECKS); return; }
    if (l.size > 0.032) { this.mark(l.p.x, l.p.z, l.size * rnd(8, 12), l.f, Math.random() < 0.5 ? Cell.POOL_A : Cell.POOL_B, undefined, 1, 1.2); return; }
    this.mark(l.p.x, l.p.z, l.size * rnd(10, 15) * (1 + Math.min(1, hs / 6)), l.f, hs > 1.2 ? Cell.SPATTER_A + Math.floor(Math.random() * 3) : Cell.SPECKS, rot, 1 + Math.min(0.6, hs / 8));
  }
  private clearBlood() {
    this.decals.clear(); this.spray.clear(); this.bleeders.length = 0; this.fountains.length = 0;
    for (const s of this.skins.values()) for (const w of s.U.uWound.value) w.w = 0;
  }

  // ------------------------------------------------------------------ blows
  /** GoreApi: a blow on c along dir (from the attacker toward it) for dmg */
  hit(c: Creature, dir: THREE.Vector3, dmg: number, o: { blunt?: boolean; at?: THREE.Vector3 } = {}) {
    const lvl = goreLevel(); if (lvl === 'off') return;
    this.stats.hits++;
    const f = fluidOf(c), d = _v2.copy(dir).setY(0); if (d.lengthSq() < 1e-6) d.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)); d.normalize();
    const p = o.at ? _v.copy(o.at) : this.strikePoint(c, d, _v);
    const sev = Math.min(1, dmg / Math.max(8, c.maxHp * 0.35));
    const sz = Math.max(0.5, Math.min(2, c.size));
    const red = lvl === 'reduced';
    // droplets: out of the wound toward the blow's source, and thrown on along the blow; a fine mist
    const n = Math.round((8 + sev * 34) * (red ? 0.25 : 1) * Math.min(1.5, sz));
    const out = new THREE.Vector3(-d.x, 0.55, -d.z), on = new THREE.Vector3(d.x, 0.35, d.z);
    const P0 = p.clone();
    this.spray.cone(P0, out, Math.ceil(n * 0.45), f, { speed: 2.2 + sev * 3, cone: 0.55, size: 0.013 * Math.sqrt(sz) });
    this.spray.cone(P0, on, Math.ceil(n * 0.55), f, { speed: 3 + sev * 4, cone: 0.4, size: 0.011 * Math.sqrt(sz) });
    if (!red) this.spray.cone(P0, out, Math.ceil(n * 0.6), f, { speed: 1.6, cone: 0.9, size: 0.006, life: 0.8 });
    if (!red) this.g.fx.spray(P0.x, P0.y, P0.z, -d.x, 0.5, -d.z, Math.round(4 + sev * 8), f.mist, { speed: 1.2, cone: 0.8, size: 1.6, life: 0.35, grav: 3 });
    // the wound on the body (full gore)
    if (!red) {
      const s = this.skinOf(c);
      if (s) { const rp = _n; s.rest(P0, rp); s.wound(rp, (0.06 + sev * 0.12) * Math.max(0.6, c.sp.pheno.length) * (o.blunt === false ? 1.15 : 1), this.now.value); }
    }
    this.wound(c, 3 + sev * 10, 0.8 + sev * 3);
    goreSfx(o.blunt === false ? 'body-bite' : 'body-hit', sz, this.vol(c.x, c.z) * (0.5 + sev * 0.5));
    if (sev > 0.5) goreSfx('gore-splat', sz, this.vol(c.x, c.z) * 0.6);
    // a heavy blow tears a chunk out (full gore)
    if (!red && sev > 0.75 && Math.random() < 0.45) this.tear(c, P0, d, 0.07 + sev * 0.07);
  }
  /** GoreApi: keep c bleeding for dur s at rate (drops per second, roughly) */
  wound(c: Creature, dur: number, rate: number) {
    if (goreLevel() === 'off') return;
    const b = this.bleeders.find((x) => x.c === c);
    if (b) { b.dur = Math.max(b.dur, b.t + dur); b.rate = Math.max(b.rate, rate); return; }
    this.bleeders.push({ c, t: 0, dur, rate, acc: 0 });
  }

  // ------------------------------------------------------------------ pieces
  private addPiece(p: Piece, c: Creature | null, limb: boolean, vel: THREE.Vector3, f: Fluid): LivePiece {
    const P = this.P;
    let body: PBody | null = null;
    if (P) {
      const pts = p.hull.length >= 12 ? p.hull : null;
      body = P.addBody({
        kind: limb ? 'gore-limb' : 'gore-gib', pos: p.at, vel, spin: { x: rnd(-6, 6), y: rnd(-4, 4), z: rnd(-6, 6) },
        shapes: [{ shape: pts ? { t: 'hull', pts } : { t: 'ball', r: Math.max(0.03, p.size * 0.3) } }],
        density: 1050, friction: 0.9, restitution: 0.05, damping: [0.15, 0.8], obj: p.mesh, group: G.DEBRIS,
        collide: G.TERRAIN | G.STATIC | G.TRUNK | G.DEBRIS | G.RAGDOLL | G.ITEM, events: true, expire: 'freeze', ccd: p.size < 0.15,
      });
    } else { p.mesh.position.copy(p.at); this.g.world.scene.add(p.mesh); }
    const lp: LivePiece = { p, body, c, limb, born: this.now.value, bleed: limb ? 4 : 1.5, dripT: 0, rot: 0, f, landed: 0, harvested: false };
    this.pieces.push(lp);
    this.budget();
    return lp;
  }
  /** past the cap the oldest gib (then the oldest limb) starts to rot into the ground */
  private budget() {
    const live = this.pieces.filter((x) => x.rot === 0);
    if (live.length <= PIECE_CAP) return;
    const old = live.find((x) => !x.limb) ?? live[0];
    old.rot = 0.001;
  }
  private dropPiece(lp: LivePiece) {
    const i = this.pieces.indexOf(lp); if (i >= 0) this.pieces.splice(i, 1);
    if (lp.body && this.P) { lp.body.obj = null; this.P.remove(lp.body); }
    disposePiece(lp.p);
  }
  /** take a piece out of the world for good (butchered: it goes to the stores); keepMesh: its model flies on */
  takePiece(lp: LivePiece, keepMesh = false) {
    lp.harvested = true;
    if (!keepMesh) { this.dropPiece(lp); return; }
    const i = this.pieces.indexOf(lp); if (i >= 0) this.pieces.splice(i, 1);
    if (lp.body && this.P) { lp.body.obj = null; this.P.remove(lp.body); }
  }
  /** the body pieces lying within r of (x, z) */
  piecesNear(x: number, z: number, r: number) { return this.pieces.filter((lp) => { const p = lp.body?.pos ?? lp.p.mesh.position; return lp.rot === 0 && (p.x - x) ** 2 + (p.z - z) ** 2 < r * r; }); }

  /** the trunk's surface nearest a world point (out: hips to chest, pushed out to the hide) and its radius (m) */
  private onTrunk(c: Creature, at: THREE.Vector3, out: THREE.Vector3): number {
    const rig = c.anim.rig, bones = c.anim.bones, chain = [rig.root, ...rig.spine.filter((b) => b !== rig.root)];
    c.mesh.updateMatrixWorld(true);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3(), seg = new THREE.Line3();
    let bd = Infinity;
    for (let i = 0; i < chain.length; i++) {
      bones[chain[i]].getWorldPosition(a);
      if (i + 1 < chain.length) bones[chain[i + 1]].getWorldPosition(b); else b.copy(a);
      seg.set(a, b).closestPointToPoint(at, true, q);
      const dd = q.distanceToSquared(at); if (dd < bd) { bd = dd; out.copy(q); }
    }
    const tr = Math.max(0.02, rig.width * c.mesh.scale.x * 0.42);
    const n = a.copy(at).sub(out); if (n.lengthSq() < 1e-6) n.set(0, 1, 0);
    out.addScaledVector(n.normalize(), tr * 0.85);
    return tr;
  }
  /** tear a chunk of radius r (m) out of c at world point at, thrown along d. It comes out of the trunk, never deeper
   *  than half its girth: a sphere through a thin leg or the neck would leave the rest of it hanging in the air (a
   *  limb comes off whole, by sever) */
  tear(c: Creature, at0: THREE.Vector3, d: THREE.Vector3, r0: number): boolean {
    if (goreLevel() !== 'on') return false;
    const s = this.skinOf(c); if (!s) return false;
    const at = new THREE.Vector3(), r = Math.min(r0, this.onTrunk(c, at0, at) * 0.5);
    if (r < 0.025) return false;
    const f = fluidOf(c), rp = new THREE.Vector3(); s.rest(at, rp);
    const rr = r / Math.max(0.2, c.growth);
    const cr = new THREE.Vector4(rp.x, rp.y, rp.z, rr);
    const p = cutPiece(c, f, { crater: cr }, this.now);
    if (!p) return false;
    s.crater(rp, rr);
    s.wound(rp, rr * 1.9, this.now.value);
    this.addPiece(p, c, false, new THREE.Vector3(d.x * rnd(2, 4.5) + c.vx, rnd(2, 4), d.z * rnd(2, 4.5) + c.vz), f);
    this.spray.cone(at, _v.set(d.x, 0.6, d.z), 18, f, { speed: 3.5, cone: 0.6, size: 0.018 });
    goreSfx('gore-rip', Math.max(0.6, c.size), this.vol(c.x, c.z));
    this.stats.gibs++;
    return true;
  }
  /** GoreApi: a flying piece of a body at (x, y, z): torn out of the nearest body there; rock and metal are chips */
  gib(x: number, y: number, z: number, kind: GibKind, col: number, size: number, o: { v?: THREE.Vector3 } = {}) {
    if (kind === 'rock' || kind === 'metal') {
      try { const P = this.P as unknown as { chips?: { spray(k: string, p: unknown, n: number, o?: unknown): void } }; P?.chips?.spray(kind === 'rock' ? 'stone' : 'metal', { x, y, z }, 2, { speed: o.v?.length() ?? 3, spread: 0.8, up: 1.4 }); } catch { /* pool */ }
      return null;
    }
    if (goreLevel() === 'off') return null;
    let best: Creature | null = null, bd = 2.2 + size * 4;
    this.g.world.near(x, z, bd, (c) => { const dd = Math.hypot(c.x - x, c.z - z); if (dd < bd) { bd = dd; best = c; } });
    const c = best as Creature | null, f = c ? fluidOf(c) : BLOOD;
    const v = o.v ?? _v2.set(rnd(-2, 2), rnd(2, 4), rnd(-2, 2));
    if (c && kind !== 'limb' && (this.skinOf(c)?.U.uCrater.value.filter((q) => q.w > 0).length ?? 3) < 3 && Math.random() < 0.6) {
      const l = Math.hypot(v.x, v.z) || 1;
      if (this.tear(c, _v.set(x, y, z), new THREE.Vector3(v.x / l, 0, v.z / l), Math.max(0.05, Math.min(0.18, size * 1.4)))) return null;
    }
    // no body to tear from: its blood flies
    this.spray.cone(_v.set(x, y, z), _n.copy(v).normalize(), 6, f, { speed: v.length(), cone: 0.4, size: Math.max(0.015, size * 0.4) });
    void col;
    return null;
  }

  // ------------------------------------------------------------------ severing
  /** what can still come off c: legs (upper or lower), the tail, the head */
  private severable(c: Creature, which: 'any' | 'head' | 'leg') {
    const rig = c.anim.rig, s = this.skins.get(c), gone = (b: number) => !!s?.cut.has(b);
    const out: { bone: number; kind: 'head' | 'leg' | 'tail'; thick: number }[] = [];
    const W = Math.max(0.04, rig.width);
    if (which !== 'leg' && rig.head > 0 && rig.plan !== 'serpent' && rig.plan !== 'gastropod') {
      const b = rig.neck.length ? rig.neck[Math.min(rig.neck.length - 1, 1)] : rig.head;
      if (!gone(b)) out.push({ bone: b, kind: 'head', thick: W * 0.35 });
    }
    if (which === 'head' && out.length) return out;
    for (const lg of rig.legs) { const b = lg.bones[Math.random() < 0.6 ? 0 : 1]; if (b !== undefined && !gone(lg.bones[0]) && !gone(b)) out.push({ bone: b, kind: 'leg', thick: W * 0.16 }); }
    if (which === 'leg') return out;
    if (rig.tail.length) { const b = rig.tail[Math.min(rig.tail.length - 1, 1)]; if (!gone(rig.tail[0]) && !gone(b)) out.push({ bone: b, kind: 'tail', thick: W * 0.14 }); }
    return which === 'head' ? out : out.filter((x) => x.kind !== 'head' || Math.random() < 0.3);
  }
  /** GoreApi: cut something off c, thrown along dir; false when nothing is left to cut (or gore is not full) */
  sever(c: Creature, dir: THREE.Vector3, which: 'any' | 'head' | 'leg' = 'any'): boolean {
    if (goreLevel() !== 'on') return false;
    const s = this.skinOf(c); if (!s) return false;
    const cands = this.severable(c, which); if (!cands.length) return false;
    const k = cands[Math.floor(Math.random() * cands.length)];
    const f = fluidOf(c), bone = c.anim.bones[k.bone];
    c.mesh.updateMatrixWorld(true);
    const joint = bone.getWorldPosition(new THREE.Vector3());
    const sub = new Set(subtree(c.anim.rig.bones, k.bone));
    const p = cutPiece(c, f, { bones: sub }, this.now, joint);
    if (!p) return false;
    s.cutBone(k.bone);
    const rp = new THREE.Vector3(); const rw = c.sp.model.restWorld[k.bone]; rp.set(rw[0], rw[1], rw[2]);
    s.wound(rp, Math.max(0.05, k.thick * 2.2) / Math.max(0.3, c.growth) * 0.9, this.now.value);
    c.severed.push(k.bone);
    const d = _v2.copy(dir).setY(0); if (d.lengthSq() < 1e-6) d.set(1, 0, 0); d.normalize();
    this.addPiece(p, c, true, new THREE.Vector3(d.x * rnd(1.5, 3.5) + c.vx, rnd(2.2, 4.2), d.z * rnd(1.5, 3.5) + c.vz), f);
    this.fountains.push({ c, bone: k.bone, t: 0, dur: c.dead ? 2.2 : 4.5, f, dir: d.clone() });
    this.spray.cone(joint, _v.set(d.x, 0.8, d.z), 34, f, { speed: 3.6, cone: 0.45, size: 0.018 });
    goreSfx('gore-rip', Math.max(0.6, c.size), this.vol(c.x, c.z)); goreSfx('gore-crunch', Math.max(0.6, c.size), this.vol(c.x, c.z) * 0.7);
    this.stats.severed++;
    try { this.g.emit('gore-sever' as never, { id: c.id, part: k.kind, x: joint.x, z: joint.z } as never); } catch { /* listener */ }
    return true;
  }

  // ------------------------------------------------------------------ deaths
  /** a death: dir the killing blow's way, overkill how far past zero it went (0..1+) */
  die(c: Creature, dir: THREE.Vector3 | null, overkill: number, blunt = false) {
    const lvl = goreLevel(); if (lvl === 'off') return;
    const f = fluidOf(c), sz = Math.max(0.5, Math.min(2.2, c.size));
    const d = dir ? _v2.copy(dir).setY(0).normalize() : _v2.set(0, 0, 0);
    const at = this.strikePoint(c, d, new THREE.Vector3());
    this.spray.cone(at, _v.set(d.x * 0.6, 1, d.z * 0.6), Math.round((18 + sz * 16) * (lvl === 'reduced' ? 0.3 : 1)), f, { speed: 2.6, cone: 0.7, size: 0.016 });
    goreSfx('gore-splat', sz, this.vol(c.x, c.z) * 0.8);
    // bleeding out where it comes to rest: the pool spreads under the chest a moment later
    const sp = this.g.world.creatures.includes(c);
    this.later(2.2, () => {
      if (!sp || goreLevel() === 'off') return;
      const ch = this.chestOf(c, _v);
      const big = lvl === 'reduced' ? 0.45 : 1;
      this.mark(ch.x, ch.z, (0.7 + sz * 0.8) * big, f, Math.random() < 0.5 ? Cell.POOL_A : Cell.POOL_B, undefined, 1, 22);
      if (lvl === 'on') this.mark(ch.x + rnd(-0.3, 0.3), ch.z + rnd(-0.3, 0.3), (0.4 + sz * 0.4), f, Cell.POOL_B, undefined, 1.3, 30);
    });
    const b = this.bleeders.find((x) => x.c === c);
    if (b) { b.dur = b.t + 6; b.rate = 3; } else this.bleeders.push({ c, t: 0, dur: 6, rate: 3, acc: 0 });
    if (lvl !== 'on') return;
    if (overkill > 0.9) this.burstSelf(c, d, Math.min(1.5, overkill));
    // a cutting kill (a bite, a claw, a horn) can take a limb or the head; a crushing one (a ram, a kick, a stomp)
    // only when it goes far past death
    else if (blunt ? overkill > 0.7 : overkill > 0.35 || Math.random() < 0.18) this.sever(c, d, overkill > 0.6 && Math.random() < 0.5 ? 'head' : 'any');
  }
  /** GoreApi: torn open from inside (a self-detonation, a blast at point blank): gibs from the belly and flanks, two
   *  limbs off; the husk stays (a corpse to butcher) */
  burstSelf(c: Creature, dir: THREE.Vector3, power: number) {
    if (goreLevel() !== 'on') { this.die(c, dir, 0); return; }
    const f = fluidOf(c), h = c.sp.pheno.height * c.growth, ch = this.chestOf(c, new THREE.Vector3());
    const n = Math.min(3, 1 + Math.round(power * 1.5));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, at = _v.set(ch.x + Math.cos(a) * c.radius * 0.5, c.y + h * rnd(0.35, 0.6), ch.z + Math.sin(a) * c.radius * 0.5);
      this.tear(c, at.clone(), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), Math.max(0.08, c.sp.pheno.length * 0.12 * c.growth));
    }
    this.sever(c, dir, 'any');
    this.sever(c, _v2.copy(dir).negate(), 'any');
    this.spray.cone(ch.clone().setY(c.y + h * 0.5), _v.set(0, 1, 0), 70, f, { speed: 5.5 * power, cone: 0.9, size: 0.02 });
    this.g.fx.spray(ch.x, c.y + h * 0.5, ch.z, 0, 1, 0, 24, f.mist, { speed: 3, cone: 1, size: 2, life: 0.6, grav: 4 });
    goreSfx('gore-rip', Math.max(0.6, c.size), this.vol(c.x, c.z)); goreSfx('gore-splat', 0.8, this.vol(c.x, c.z));
    for (let i = 0; i < 5; i++) this.mark(ch.x + rnd(-1.6, 1.6) * power, ch.z + rnd(-1.6, 1.6) * power, rnd(0.4, 0.9), f, Cell.SPATTER_A + i % 3, Math.random() * 6.28, 1.3);
  }
  /** the chest of a body in the world (a ragdoll moves it) */
  chestOf(c: Creature, out: THREE.Vector3) {
    const rig = c.anim.rig, b = rig.spine.length ? rig.spine[rig.spine.length - 1] : rig.root;
    const bone = c.anim.bones[b] ?? c.anim.bones[0];
    c.mesh.updateMatrixWorld(true);
    return bone.getWorldPosition(out);
  }
  later(s: number, fn: () => void) { this.pending.push({ at: this.now.value + s, fn }); }
  /** a creature left the world (removed, butchered to the bone): its wound state goes */
  forget(c: Creature) { const s = this.skins.get(c); if (s) { s.dispose(); this.skins.delete(c); } this.bleeders = this.bleeders.filter((b) => b.c !== c); this.fountains = this.fountains.filter((b) => b.c !== c); }

  // ------------------------------------------------------------------ per frame
  update(dt: number) {
    const t0 = performance.now(), g = this.g;
    this.now.value = g.world.time;
    const sun = g.world.sun as unknown as { light: THREE.DirectionalLight; hemi: THREE.HemisphereLight; dir: THREE.Vector3 };
    this.spray.update(dt, sun?.light ? { dir: sun.dir ?? _v.set(0.4, 0.8, 0.3), col: new THREE.Color().copy(sun.light.color).multiplyScalar(sun.light.intensity * 0.6), amb: new THREE.Color().copy(sun.hemi.color).multiplyScalar(sun.hemi.intensity * 0.45) } : undefined);
    this.decals.update(this.now.value);
    for (const s of this.skins.values()) s.update(this.now.value);
    if (this.pending.length) { const due = this.pending.filter((p) => p.at <= this.now.value); if (due.length) { this.pending = this.pending.filter((p) => p.at > this.now.value); for (const p of due) { try { p.fn(); } catch (e) { console.error('gore later', e); } } } }
    if (dt > 0) {
      this.bleed(dt);
      this.pump(dt);
      this.tickPieces(dt);
    }
    for (const [c, s] of this.skins) if (!g.world.creatures.includes(c) && !c.mesh.parent) { s.dispose(); this.skins.delete(c); }
    this.stats.ms = this.stats.ms * 0.9 + (performance.now() - t0) * 0.1;
  }
  /** wounds drip as the body moves (a trail of drops behind a hurt beast) */
  private bleed(dt: number) {
    for (let i = this.bleeders.length - 1; i >= 0; i--) {
      const b = this.bleeders[i], c = b.c;
      b.t += dt;
      if (b.t > b.dur || !c.mesh.parent) { this.bleeders.splice(i, 1); continue; }
      if (!c.mesh.visible && !c.dead) continue;
      const k = 1 - b.t / b.dur;
      b.acc += dt * b.rate * (0.4 + k);
      while (b.acc >= 1) {
        b.acc -= 1;
        const f = fluidOf(c), h = c.sp.pheno.height * c.growth;
        const x = c.x + rnd(-0.5, 0.5) * c.radius, z = c.z + rnd(-0.5, 0.5) * c.radius;
        this.spray.emit(x, c.y + c.air + h * rnd(0.3, 0.55), z, c.vx * 0.6 + rnd(-0.2, 0.2), rnd(-0.5, 0.2), c.vz * 0.6 + rnd(-0.2, 0.2), rnd(0.014, 0.03), f, 3);
      }
    }
  }
  /** a stump pumps in spurts that weaken with the heart */
  private pump(dt: number) {
    for (let i = this.fountains.length - 1; i >= 0; i--) {
      const ft = this.fountains[i], c = ft.c;
      const prev = ft.t; ft.t += dt;
      if (ft.t > ft.dur || !c.mesh.parent) { this.fountains.splice(i, 1); continue; }
      const beat = c.dead ? 0.55 : 0.42;
      if (Math.floor(prev / beat) === Math.floor(ft.t / beat)) continue;
      const k = 1 - ft.t / ft.dur, bone = c.anim.bones[ft.bone]; if (!bone) continue;
      c.mesh.updateMatrixWorld(true);
      const p = bone.getWorldPosition(_v);
      // the stump's outward direction: from the parent joint through this one
      const par = c.anim.rig.bones[ft.bone]?.parent ?? -1, pb = par >= 0 ? c.anim.bones[par] : null;
      const d = pb ? _n.copy(p).sub(pb.getWorldPosition(_v2)).normalize() : _n.set(0, 1, 0);
      d.y = Math.max(d.y, 0.15);
      this.spray.cone(p, d, Math.round(8 + k * 14), ft.f, { speed: 1.6 + k * 3.2, cone: 0.18, size: 0.014 + k * 0.008, jitter: 0.01 });
      if (k > 0.5) goreSfx('gore-drip', 1.2, this.vol(c.x, c.z) * 0.4 * k);
    }
  }
  private tickPieces(dt: number) {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const lp = this.pieces[i], obj = lp.p.mesh;
      // bleeding from the cut while it is fresh
      if (lp.bleed > 0 && goreLevel() !== 'off') {
        lp.bleed -= dt; lp.dripT -= dt;
        const moving = lp.body ? lp.body.speed() > 0.3 : false;
        if (lp.dripT <= 0) {
          lp.dripT = moving ? 0.05 : 0.3;
          const w = obj.localToWorld(_v.copy(lp.p.cutAt));
          this.spray.emit(w.x, w.y, w.z, rnd(-0.3, 0.3), moving ? rnd(-0.5, 0.5) : -0.2, rnd(-0.3, 0.3), moving ? rnd(0.012, 0.026) : rnd(0.03, 0.045), lp.f, 2);
        }
      }
      // rotting into the ground (over the cap): darker, sinking, then gone into the soil
      if (lp.rot > 0) {
        lp.rot += dt;
        if (lp.body && !lp.body.frozen && this.P) { this.P.freeze(lp.body); }
        obj.position.y -= dt * 0.03 * Math.max(0.3, lp.p.size);
        obj.scale.setScalar(Math.max(0.01, 1 - lp.rot / 30));
        if (lp.rot > 30) this.dropPiece(lp);
      }
    }
  }
  dispose() {
    this.offSettings();
    for (const lp of [...this.pieces]) this.dropPiece(lp);
    for (const s of this.skins.values()) s.dispose();
    this.decals.dispose(); this.spray.dispose();
  }
}
