// Eating piece by piece (DESIGN.md 4, 5): carcasses with meat regions torn off chunk by chunk (the player bites, then
// pulls back until the chunk tears: a light tug QTE), rot that spreads smell and draws flies and scavengers and poisons
// a gut not made for it, grazing and browsing, drinking, scat as physics objects with scent markers, and vomiting.
import * as THREE from 'three';
import type { Game } from './play';
import type { Creature } from './creature';
import type { Plant } from './flora';
import type { FoodKind } from '../sim/stomach';
import { FOOD } from '../sim/stomach';
import { BLOOD } from '../../gore/fluids';
import { clamp } from '../../core/rand';
import { inkless } from './look';
import { G as GRP } from '../../physics/world';

export interface Carcass { c: Creature; meat: number; total: number; rot: number; killerGroup: number; stripped: Set<string>; flies: THREE.Points | null; buzz: number; eatT: number }
export interface Item { kind: FoodKind; kg: number; obj: THREE.Object3D; body: unknown; t: number; tox: number }
export interface Scat { x: number; z: number; owner: string; sp: string; t: number; obj: THREE.Object3D; body: unknown; kg: number }
interface Tug { car: Carcass; region: string; tension: number; grip: boolean; idle: number; chunk: THREE.Object3D | null; chunkT: number }
const SOCK: Record<string, 'head' | 'chest' | 'belly' | 'tail' | 'footFL' | 'footFR' | 'footHL' | 'footHR'> = { head: 'head', neck: 'chest', torso: 'belly', legFL: 'footFL', legFR: 'footFR', legHL: 'footHL', legHR: 'footHR', tail: 'tail' };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Feed {
  readonly carcasses: Carcass[] = []; readonly items: Item[] = []; readonly scats: Scat[] = [];
  tug: Tug | null = null;
  private flyGeo: THREE.BufferGeometry;
  private flyMat: THREE.PointsMaterial;
  constructor(readonly G: Game) {
    this.flyGeo = new THREE.BufferGeometry(); this.flyGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(26 * 3), 3));
    this.flyMat = inkless(new THREE.PointsMaterial({ color: 0x0a0a08, size: 0.045, sizeAttenuation: true }));
  }
  /** a dead animal becomes a carcass */
  add(c: Creature, killer: Creature | null) {
    const total = c.mass * 0.5;
    this.carcasses.push({ c, meat: total, total, rot: 0, killerGroup: killer?.group ?? -1, stripped: new Set(), flies: null, buzz: 2, eatT: 0 });
  }
  of(c: Creature) { return this.carcasses.find((x) => x.c === c) ?? null; }
  /** the nearest carcass with meat within r (by smell: rotting ones reach further) */
  nearCarcass(c: Creature, r: number, smell = false): Carcass | null {
    let best: Carcass | null = null, bd = Infinity;
    for (const k of this.carcasses) {
      if (k.meat <= 0.05 || k.c === c) continue;
      const reach = smell ? r * (0.4 + k.rot * 1.6) : r, d = c.dist(k.c.pos);
      if (d < reach && d < bd) { bd = d; best = k; }
    }
    return best;
  }
  /** where a region of a carcass is (its socket on the body) */
  regionAt(k: Carcass, region: string, out = new THREE.Vector3()) {
    const s = k.c.body?.socket(SOCK[region] ?? 'belly');
    return s ? s.getWorldPosition(out) : out.copy(k.c.pos);
  }
  private nearestRegion(k: Carcass, p: THREE.Vector3) {
    let best = '', bd = Infinity;
    for (const r of k.c.body?.regions ?? []) { if (k.stripped.has(r)) continue; const d = this.regionAt(k, r, _w).distanceTo(p); if (d < bd) { bd = d; best = r; } }
    return best;
  }
  /** what a torn chunk is as food: organs and fat from the belly, carrion once it rots */
  private kindOf(k: Carcass, region: string): FoodKind {
    if (k.rot > 0.55) return 'carrion';
    if (region === 'torso') { const r = Math.random(); return r < 0.45 ? 'organ' : r < 0.7 ? 'fat' : 'meat'; }
    return 'meat';
  }
  /** tear one chunk off a region; the chunk's kilograms (0 when the carcass is bare) */
  private tearFrom(k: Carcass, region: string): { obj: THREE.Object3D | null; kg: number } {
    const obj = k.c.body?.tear(region) ?? null;
    if (!obj) { k.stripped.add(region); if (k.stripped.size >= (k.c.body?.regions.length ?? 1)) k.meat = 0; return { obj: null, kg: 0 }; }
    const kg = Math.min(k.meat, (obj.userData.kg as number) ?? k.c.mass * 0.02);
    k.meat = Math.max(0, k.meat - kg);
    // a gout of blood where it tore (less from an old carcass)
    const p = obj.position, G = this.G;
    if (k.rot < 0.5) G.spray.cone(p, _v.set(Math.random() - 0.5, 0.6, Math.random() - 0.5).normalize(), 10, BLOOD, { speed: 2.2, size: 0.02 });
    G.sound('ex-tear', p, Math.cbrt(k.c.mass / 60));
    return { obj, kg };
  }
  /** swallow food: the stomach takes it; quest facts for the player's group */
  swallow(c: Creature, kind: FoodKind, kg: number, tox = 0, from: Carcass | null = null) {
    c.st.add(kind, kg, tox);
    if (c.isPlayer) { const f = this.G.facts; f.chunks++; if (from && from.killerGroup !== 1) f.scavenged++; }
    this.G.sound('ex-gulp', c.pos, Math.cbrt(c.mass / 60) * 0.8, 0.5);
  }
  // ------------------------------------------------------------------------------------------------ AI eating
  aiEat(c: Creature, k: Carcass, dt: number) {
    c.face = Math.atan2(k.c.pos.x - c.pos.x, k.c.pos.z - c.pos.z);
    k.eatT += dt;
    if (c.busy > 0 || c.attackCd > 0) return;
    c.busy = 1.3 * Math.cbrt(c.mass / 60) ** 0.3;
    void c.body?.act('tear');
    const region = this.nearestRegion(k, c.pos);
    if (!region) { k.meat = 0; return; }
    const { obj, kg } = this.tearFrom(k, region);
    if (obj) { obj.removeFromParent(); }
    if (kg > 0) {
      const bite = Math.min(kg, c.mass * 0.035);
      this.swallow(c, this.kindOf(k, region), bite, k.rot * 0.8, k);
      // a big carcass shared: what a small eater cannot swallow stays on the carcass
      if (kg > bite) k.meat += kg - bite;
    }
  }
  /** graze, browse or pick at a plant; false when it has nothing left */
  graze(c: Creature, p: Plant, dt: number): boolean {
    void dt;
    c.face = Math.atan2(p.x - c.pos.x, p.z - c.pos.z);
    if (c.busy > 0) return true;
    c.busy = 1.2;
    const kind: FoodKind = p.kind === 'grass' ? 'grass' : p.kind === 'leaf' ? 'leaf' : 'fruit';
    const want = c.mass * (kind === 'grass' ? 0.005 : kind === 'leaf' ? 0.006 : 0.02);
    void c.body?.act(kind === 'fruit' ? 'bite' : 'graze');
    const got = this.G.flora.take(p, want);
    if (got <= 0) return false;
    this.swallow(c, kind, got);
    if (p.kind === 'leaf' && p.leaf < 0.05 && !p.stripped) { p.stripped = true; if (c.isPlayer) this.G.facts.stripped++; }
    return true;
  }
  drink(c: Creature, dt: number) {
    if (c.busy <= 0) { void c.body?.act('drink'); c.busy = 1; this.G.sound('ex-drink', c.pos, Math.cbrt(c.mass / 60), 0.6); }
    c.st.add('water', c.mass * 0.012 * dt);
  }
  // ------------------------------------------------------------------------------------------------ the player
  /** E / LMB on a carcass: bite and grip (then pull back to tear) */
  playerBite(P: Creature): boolean {
    const front = _v.set(P.pos.x + Math.sin(P.face) * P.reach * 0.7, P.pos.y, P.pos.z + Math.cos(P.face) * P.reach * 0.7);
    let best: Carcass | null = null, bd = Infinity;
    for (const k of this.carcasses) { if (k.meat <= 0.05) continue; const d = Math.hypot(k.c.pos.x - front.x, k.c.pos.z - front.z) - k.c.radius - k.c.length * 0.3; if (d < P.reach + 0.8 && d < bd) { bd = d; best = k; } }
    if (!best) return false;
    const region = this.nearestRegion(best, front.clone());
    if (!region) return false;
    this.tug = { car: best, region, tension: 0, grip: false, idle: 0, chunk: null, chunkT: 0 };
    P.busy = 0.5;
    void P.body?.act('bite').then(() => { if (this.tug && this.tug.car === best) { this.tug.grip = true; this.G.sound('ex-bite', P.pos, Math.cbrt(P.mass / 60)); } });
    return true;
  }
  /** the tug: `pull` m/s of pulling back (mouse or S), `held`: E / LMB still down */
  playerTug(P: Creature, dt: number, pull: number, held: boolean) {
    const t = this.tug; if (!t) return;
    if (t.chunk) {
      // the torn chunk swings up to the jaws, then down the throat
      t.chunkT += dt;
      const jaw = P.body?.socket('jaw'); if (jaw) jaw.getWorldPosition(_w); else _w.copy(P.pos).setY(P.pos.y + P.height);
      t.chunk.position.lerp(_w, clamp(t.chunkT * 6, 0, 1));
      if (t.chunkT > 0.45) {
        const ch = t.chunk; t.chunk = null;
        const kg = ch.userData.kg as number, bite = Math.min(kg, P.mass * 0.03), kind = ch.userData.food as FoodKind;
        void P.body?.act('gulp');
        this.swallow(P, kind, bite, t.car.rot * 0.8, t.car);
        if (kg - bite > 0.1) this.drop(kind, kg - bite, ch, t.car.rot * 0.8);
        else ch.removeFromParent();
        this.tug = null;
      }
      return;
    }
    if (!held) { this.tug = null; return; }
    if (!t.grip) return;
    P.busy = 0.25;
    const k = t.car, p = this.regionAt(k, t.region, _w);
    P.face = Math.atan2(p.x - P.pos.x, p.z - P.pos.z);
    const tough = 0.7 + Math.cbrt(k.c.mass) / 14 * (1 - k.rot * 0.5);
    t.tension = clamp(t.tension + (pull * 0.55 / tough - 0.22) * dt, 0, 1.2);
    t.idle = pull < 0.08 ? t.idle + dt : 0;
    if (t.idle > 1.6) { this.tug = null; this.G.toast('Lost the grip.'); return; }
    if (t.tension >= 1) this.tearNow(P);
  }
  /** the chunk comes free (also the QA hook's shortcut) */
  tearNow(P: Creature): boolean {
    const t = this.tug; if (!t) return false;
    const { obj, kg } = this.tearFrom(t.car, t.region);
    if (!obj) {
      const next = this.nearestRegion(t.car, P.pos);
      if (next) { t.region = next; t.tension = 0.4; return false; }
      this.tug = null; this.G.toast('Only bones are left.'); return false;
    }
    obj.userData.kg = kg; obj.userData.food = this.kindOf(t.car, t.region);
    this.G.scene.add(obj);
    t.chunk = obj; t.chunkT = 0;
    void P.body?.act('tear');
    return true;
  }
  /** leave food on the ground (a leftover chunk, vomit, a fallen cone) as a physics object */
  drop(kind: FoodKind, kg: number, obj: THREE.Object3D, tox = 0) {
    const G = this.G;
    if (!obj.parent) G.scene.add(obj);
    const r = Math.max(0.05, Math.cbrt(kg / 1000 / 4.2));
    const body = G.P ? G.P.addBody({ kind: 'food', pos: { x: obj.position.x, y: obj.position.y + 0.1, z: obj.position.z }, shapes: [{ shape: { t: 'ball', r } }], obj, group: GRP.ITEM, collide: GRP.TERRAIN | GRP.STATIC | GRP.ITEM, density: 1000, budget: true, expire: 'freeze' }) : null;
    if (!body) obj.position.y = G.W.height(obj.position.x, obj.position.z) + r * 0.6;
    this.items.push({ kind, kg, obj, body, t: 0, tox });
  }
  /** E on food lying on the ground: pick it up and swallow it */
  playerPick(P: Creature): boolean {
    let best: Item | null = null, bd = P.reach + 0.6;
    for (const it of this.items) { const d = Math.hypot(it.obj.position.x - P.pos.x - Math.sin(P.face) * P.reach * 0.5, it.obj.position.z - P.pos.z - Math.cos(P.face) * P.reach * 0.5); if (d < bd) { bd = d; best = it; } }
    if (!best) return false;
    const bite = Math.min(best.kg, P.mass * 0.03);
    void P.body?.act('gulp');
    this.swallow(P, best.kind, bite, best.tox);
    best.kg -= bite;
    if (best.kg < 0.05) this.removeItem(best); else best.obj.scale.multiplyScalar(Math.cbrt((best.kg) / (best.kg + bite)));
    return true;
  }
  private removeItem(it: Item) {
    const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1);
    if (it.body && this.G.P) this.G.P.remove(it.body as never); else it.obj.removeFromParent();
  }
  // ------------------------------------------------------------------------------------------------ out the other end
  /** P, or forced when the bowel is full: scat as a physics object, colour and size by diet, a scent marker */
  poop(c: Creature, forced = false): boolean {
    if (c.st.bowelFill < (forced ? 0.9 : 0.2) || c.busy > 0.3) return false;
    c.busy = 1.2;
    void c.body?.act('poop').then(() => {
      const s = c.st.poop(); if (!s) return;
      const G = this.G, back = _v.set(c.pos.x - Math.sin(c.face) * c.length * 0.4, c.pos.y + c.height * 0.5, c.pos.z - Math.cos(c.face) * c.length * 0.4).clone();
      const obj = scatMesh(s.mass, s.meat, s.seeds > 0.05);
      obj.position.copy(back);
      G.scene.add(obj);
      const r = Math.max(0.03, Math.cbrt(s.mass / 1000 / 4.2));
      const body = G.P ? G.P.addBody({ kind: 'scat', pos: { x: back.x, y: back.y, z: back.z }, vel: { x: -Math.sin(c.face) * 0.6, y: -0.5, z: -Math.cos(c.face) * 0.6 }, shapes: [{ shape: { t: 'capsule', hh: r * 0.8, r: r * 0.7 }, rot: { x: 0.7071, y: 0, z: 0, w: 0.7071 } }], obj, group: GRP.ITEM, collide: GRP.TERRAIN | GRP.STATIC | GRP.ITEM, density: 1050, budget: true, expire: 'freeze' }) : null;
      if (!body) obj.position.y = G.W.height(back.x, back.z) + r * 0.5;
      this.scats.push({ x: back.x, z: back.z, owner: c.id, sp: c.sp.id, t: 0, obj, body, kg: s.mass });
      G.sound('ex-poop', back, Math.cbrt(c.mass / 60), 0.7);
      if (c.isPlayer) G.facts.marks.push([back.x, back.z]);
    });
    return true;
  }
  /** what comes back up: the stomach empties onto the ground */
  vomit(c: Creature) {
    const up = c.st.vomit();
    c.busy = 1.4; c.vit.hydration = Math.max(0, c.vit.hydration - 6); c.vit.toxin *= 0.5;
    void c.body?.act('vomit').then(() => {
      const G = this.G, at = _v.set(c.pos.x + Math.sin(c.face) * c.reach * 0.6, 0, c.pos.z + Math.cos(c.face) * c.reach * 0.6);
      at.y = G.W.height(at.x, at.z) + 0.02;
      const kg = up.reduce((s, p) => s + p.mass, 0);
      const col = up.length ? FOOD[up[0].kind].col : 0x6a5a3a;
      G.decals.add(at.clone(), new THREE.Vector3(0, 1, 0), clamp(Math.sqrt(kg) * 0.35, 0.25, 2.5), BLOOD, { wet: col, deep: col, dry: col, grow: 0.6 });
      G.sound('ex-vomit', at, Math.cbrt(c.mass / 60));
      for (const p of up) if ((p.kind === 'meat' || p.kind === 'organ' || p.kind === 'carrion') && p.mass > 0.2) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(Math.cbrt(p.mass / 1000 / 4.2), 1), inkless(new THREE.MeshStandardMaterial({ color: 0x5a2a20, roughness: 0.4 })));
        m.position.copy(at).add(new THREE.Vector3(Math.random() - 0.5, 0.3, Math.random() - 0.5));
        this.drop('carrion', p.mass, m, 0.7);
      }
    });
    if (c.isPlayer) this.G.toast(c.st.urge === 'toxic' ? 'Poisoned: you threw up.' : 'Overfull: you threw up.');
  }

  update(dt: number) {
    const G = this.G;
    for (const k of [...this.carcasses]) {
      k.c.deadT += dt;
      k.rot = clamp(k.c.deadT / 360, 0, 1);
      // flies once it starts to turn
      if (k.rot > 0.2 && k.meat > 0.1) {
        if (!k.flies) { k.flies = new THREE.Points(this.flyGeo.clone(), this.flyMat); G.scene.add(k.flies); }
        const p = k.flies.geometry.attributes.position as THREE.BufferAttribute, t = G.clock.t;
        for (let i = 0; i < p.count; i++) { const a = t * (2 + (i % 5)) + i * 2.4, r = 0.3 + (i % 7) * 0.12 * k.c.lenK; p.setXYZ(i, k.c.pos.x + Math.sin(a) * r, k.c.pos.y + k.c.height * 0.5 + 0.3 + Math.sin(a * 1.7 + i) * 0.25, k.c.pos.z + Math.cos(a * 1.3) * r); }
        p.needsUpdate = true;
        k.buzz -= dt; if (k.buzz < 0) { k.buzz = 3 + Math.random() * 3; G.sound('ex-flies', k.c.pos, 1, 0.5); }
      } else if (k.flies) { k.flies.removeFromParent(); k.flies = null; }
      // long gone: bones and stains only, then nothing
      if (k.c.deadT > 900 || (k.meat <= 0.05 && k.c.deadT > 240)) {
        k.flies?.removeFromParent();
        this.carcasses.splice(this.carcasses.indexOf(k), 1);
        G.removeCreature(k.c);
      }
    }
    for (const s of [...this.scats]) { s.t += dt; if (s.t > 420) { this.scats.splice(this.scats.indexOf(s), 1); if (s.body && G.P) G.P.remove(s.body as never); else s.obj.removeFromParent(); } }
    for (const it of [...this.items]) { it.t += dt; if (it.t > 600) this.removeItem(it); }
  }
}

/** scat: a few lumps, dark from meat, olive from plants, speckled with seeds */
function scatMesh(kg: number, meat: number, seeds: boolean) {
  const g = new THREE.Group(), r = Math.max(0.03, Math.cbrt(kg / 1000 / 4.2)), col = new THREE.Color(0x4a4424).lerp(new THREE.Color(0x231a13), meat);
  const mat = inkless(new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0 }));
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r * (0.75 - i * 0.12), r * (1.2 - i * 0.25), 3, 7), mat);
    m.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.6, Math.random() * 3, 0); m.position.set((Math.random() - 0.5) * r, i * r * 0.3, (i - 1) * r * 0.9); m.castShadow = true;
    g.add(m);
  }
  if (seeds) for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(r * 0.12, 5, 4), inkless(new THREE.MeshStandardMaterial({ color: 0xc8a060, roughness: 0.5 }))); s.position.set((Math.random() - 0.5) * r * 2, r * 0.5, (Math.random() - 0.5) * r * 2); g.add(s); }
  return g;
}
