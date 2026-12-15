// Combat (DESIGN.md 11): attacks by body parts (lunge bite, sickle claw, horn charge, tail strike), hit locations
// (head, neck, body, legs, tail), damage from mass, speed and sharpness against armour, stamina costs, blood through
// src/gore (spray and decals), and the grapple: a bite that holds a smaller animal starts a struggle QTE (mash A/D to
// keep the hold, hold LMB to pin and wound, Space to throw). Dominance fights stop at submission, not death.
import * as THREE from 'three';
import type { Game } from './play';
import type { Creature } from './creature';
import { tk, tr } from '../sim/genome';
import { BLOOD } from '../../gore/fluids';
import { clamp, wrapA } from '../../core/rand';

export type Attack = 'bite' | 'claw' | 'charge' | 'tail';
const COST: Record<Attack, [number, number]> = { bite: [8, 0.8], claw: [6, 0.6], charge: [15, 1.8], tail: [10, 1.3] };
const REGION_K: Record<string, [number, number]> = { head: [1.6, 0.7], neck: [1.4, 1.4], torso: [1, 1], legFL: [0.7, 0.8], legFR: [0.7, 0.8], legHL: [0.7, 0.8], legHR: [0.7, 0.8], tail: [0.5, 0.6] };
export interface Grapple { a: Creature; b: Creature; s: number; t: number; lastKey: string; pin: boolean; dmgT: number }
const _v = new THREE.Vector3(), _d = new THREE.Vector3();

export class Combat {
  grapple: Grapple | null = null;
  constructor(readonly G: Game) {}

  /** the attacks a body allows, best first */
  kinds(c: Creature): Attack[] {
    const k: Attack[] = [];
    for (const a of c.sp.attacks) k.push(a);
    if (tr(c.g, 'part_horns', 0) > 0.3 && !k.includes('charge')) k.push('charge');
    if (tr(c.g, 'part_club', 0) > 0.3 && !k.includes('tail')) k.push('tail');
    if (tr(c.g, 'part_sickle', 0) > 0.3 && !k.includes('claw')) k.push('claw');
    return k;
  }
  /** the target in reach in front (tail: behind and to the sides) */
  inReach(a: Creature, kind: Attack): Creature | null {
    let best: Creature | null = null, bd = Infinity;
    for (const o of this.G.creatures) {
      if (o === a || o.dead) continue;
      const d = a.dist(o) - o.radius;
      if (d > a.reach + (kind === 'charge' ? 1.2 : 0.5)) continue;
      const ang = Math.abs(wrapA(Math.atan2(o.pos.x - a.pos.x, o.pos.z - a.pos.z) - a.face));
      if (kind === 'tail' ? ang < 1.4 : ang > 1.1) continue;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  /** start an attack: the body acts, the blow lands at its key moment */
  attack(a: Creature, kind: Attack, target: Creature | null, dominance = false): boolean {
    const [cost, cd] = COST[kind];
    if (a.attackCd > 0 || a.dead || a.vit.stamina < cost * 0.5) return false;
    a.attackCd = cd; a.vit.stamina = Math.max(0, a.vit.stamina - cost);
    const act = kind === 'tail' ? 'shake' : 'bite';
    if (kind === 'charge') { a.vel.x += Math.sin(a.face) * a.sp.speed.run * 0.8; a.vel.z += Math.cos(a.face) * a.sp.speed.run * 0.8; }
    const speed = Math.hypot(a.vel.x, a.vel.z);
    void a.body?.act(act).then(() => {
      const t = target && !target.dead && a.dist(target) - target.radius < a.reach + 1.4 ? target : this.inReach(a, kind);
      if (t) this.land(a, t, kind, speed, dominance);
      else this.G.sound('ex-whoosh', a.pos, Math.cbrt(a.mass / 60), 0.5);
    });
    return true;
  }
  /** AI: the best attack for where the target is */
  ai(a: Creature, t: Creature, dominance = false) {
    const ks = this.kinds(a);
    const ang = Math.abs(wrapA(Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z) - a.face));
    const kind = ang > 1.6 && ks.includes('tail') ? 'tail' : ks.includes('charge') && a.dist(t) > a.reach * 0.8 ? 'charge' : ks.includes('claw') && Math.random() < 0.35 ? 'claw' : ks[0];
    a.face = Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z);
    // Sawjaws and Vireths hold on: a grapple with the player
    if (kind === 'bite' && t.isPlayer && !this.grapple && (a.sp.id === 'sawjaw' || a.sp.id === 'vireth') && t.mass < a.mass * 1.5 && Math.random() < 0.45) { this.attack(a, kind, t); this.start(a, t); return; }
    this.attack(a, kind, t, dominance);
  }
  /** a blow lands: location, damage, bleeding, a broken leg, blood, the flinch */
  land(a: Creature, b: Creature, kind: Attack, speed: number, dominance = false) {
    const G = this.G;
    // a dodge in time: the blow meets air
    if (b.dodgeT > 0 && !this.grapple) { G.sound('ex-whoosh', b.pos, Math.cbrt(a.mass / 60), 0.6); return; }
    const regions = b.body?.regions ?? ['torso'];
    // where it lands: small attackers reach legs and tail, big ones the neck and head
    const rel = Math.log2(a.height / Math.max(0.2, b.height));
    const pick = (): string => {
      const r = Math.random() + rel * 0.25;
      const legs = regions.filter((x) => x.startsWith('leg'));
      if (kind === 'tail') return Math.random() < 0.5 && legs.length ? legs[(Math.random() * legs.length) | 0] : 'torso';
      if (r < 0.25 && legs.length) return legs[(Math.random() * legs.length) | 0];
      if (r < 0.32 && regions.includes('tail')) return 'tail';
      if (r < 0.72) return 'torso';
      return r < 0.9 ? 'neck' : 'head';
    };
    const region = pick(), [rk, bk] = REGION_K[region] ?? [1, 1];
    const part = kind === 'charge' ? 1 + tr(a.g, 'part_horns', 0) * 1.2 : kind === 'tail' ? 1 + tr(a.g, 'part_club', 0) * 1.4 : kind === 'claw' ? 0.8 + tr(a.g, 'part_sickle', 0) * 0.8 : 1;
    const sharp = kind === 'bite' ? a.sp.sharp : kind === 'claw' ? Math.max(a.sp.sharp, 0.7) : 0.25;
    const A = Math.cbrt(a.mass) * (0.5 + a.sp.bite * tk(a.g, 'bite', 0.85, 1.2)) * (0.6 + sharp) * (1 + Math.max(0, speed - 2) / 5) * part;
    const armour = clamp(b.sp.armour + (tr(b.g, 'armour') - 0.5) * 0.3 + tr(b.g, 'part_plates', 0) * 0.15, 0, 0.9);
    const D = Math.cbrt(b.mass) * (1 + armour * 2);
    let dmg = 22 * A / D * rk * (0.85 + Math.random() * 0.3);
    if (dominance) dmg *= 0.35;
    const blunt = kind === 'charge' || kind === 'tail';
    b.vit.wound(region, dmg, dominance ? 0 : dmg * sharp * 0.006 * bk, blunt);
    b.killer = a; b.stunT = Math.max(b.stunT, blunt ? 0.6 : 0.2);
    G.rel.note(b.id, a.id, 'attacked', 1, G.clock.t);
    // the flinch and the knock
    _d.set(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z).normalize();
    const imp = _d.clone().multiplyScalar(Math.cbrt(a.mass) * (blunt ? 2 : 0.6));
    const s = b.body?.socket(region === 'head' || region === 'neck' ? 'head' : region === 'tail' ? 'tail' : 'chest');
    const at = s ? s.getWorldPosition(new THREE.Vector3()) : b.pos.clone().setY(b.pos.y + b.height * 0.7);
    b.body?.hit(at, imp, region);
    b.vel.addScaledVector(_d, Math.min(6, Math.cbrt(a.mass / b.mass) * (blunt ? 2.5 : 0.8)));
    // blood: a spray along the blow and drops on the ground
    if (!dominance && dmg > 3) {
      G.spray.cone(at, _v.copy(_d).setY(0.35).normalize(), Math.min(40, 6 + dmg), BLOOD, { speed: 2.5 + dmg * 0.05, size: 0.016 + Math.min(0.03, dmg * 0.0008) });
      if (dmg > 12) G.decals.add(new THREE.Vector3(b.pos.x, G.W.height(b.pos.x, b.pos.z) + 0.02, b.pos.z), new THREE.Vector3(0, 1, 0), Math.min(1.4, 0.2 + dmg * 0.02), BLOOD, { grow: 0.8 });
    }
    G.sound(blunt ? 'ex-thud' : 'ex-hit', at, Math.cbrt(b.mass / 60), 0.9);
    if (a.isPlayer || b.isPlayer) G.shake(Math.min(1, dmg / 40));
    // the victim answers: herds flee, the brave turn on it, the injured call for help
    if (!b.isPlayer && !dominance) {
      if (b.vit.health < 45 && Math.random() < 0.5) G.calls.call(b, 'distress');
      if (b.sp.diet.meat > 0.5 || b.strength > a.strength * 0.8) { b.target = a; b.mode = 'chase'; }
    }
    if (b.vit.health <= 0 || !b.vit.alive) {
      if (dominance) { b.vit.health = 5; b.vit.alive = true; } else G.kill(b, 'predation', a);
    }
    // dominance: the loser submits
    if (dominance && b.vit.health < 55) this.submit(b, a);
    // a bite on smaller prey can hold it: the grapple
    if (a.isPlayer && kind === 'bite' && !b.dead && !this.grapple && b.mass < a.mass * 1.3 && !dominance) this.start(a, b);
  }
  submit(loser: Creature, winner: Creature) {
    const G = this.G;
    loser.mode = 'idle'; loser.target = null; winner.target = null; winner.mode = winner.isPlayer ? winner.mode : 'follow';
    if (winner.isPlayer) { loser.bond = 60; loser.dominance = 0.3; G.facts.dominance++; G.toast(`${loser.sp.name} submits. You lead.`); }
    else if (loser.isPlayer) {
      // the challenger takes some of the group with it
      winner.group = 0; winner.mode = 'leave'; let n = 0;
      for (const o of G.creatures) if (o.group === 1 && !o.isPlayer && o.bond < 50 && n < 2) { o.mode = 'leave'; n++; }
      G.toast('You lost the challenge. The challenger leaves with its followers.');
    }
  }
  // ------------------------------------------------------------------------------------------------ grapple QTE
  start(a: Creature, b: Creature) {
    this.grapple = { a, b, s: a.isPlayer ? 0.5 : 0.15, t: 0, lastKey: '', pin: false, dmgT: 0 };
    a.busy = b.busy = 1;
    if (!b.isPlayer) this.G.calls.call(b, 'distress');
  }
  /** the player's side: `mash` true on an alternating A/D press, pin = LMB held, thrown = Space */
  updateGrapple(dt: number, mash: boolean, pin: boolean, thrown: boolean) {
    const g = this.grapple; if (!g) return;
    const { a, b } = g, G = this.G;
    g.t += dt;
    if (a.dead || b.dead || a.dist(b) > a.reach + b.radius + 3) { this.end(); return; }
    a.busy = b.busy = 0.3;
    const ratio = Math.cbrt(b.strength / Math.max(0.1, a.strength));
    // the held one struggles (its strength against the holder's); the player mashes against it
    const playerHolds = a.isPlayer;
    if (playerHolds) { g.s += dt * 0.32 * ratio * (pin ? 1.4 : 1); if (mash) g.s -= 0.085; }
    g.pin = pin && playerHolds;
    // the holder's jaws work: damage over time, more when pinned
    g.dmgT += dt;
    if (g.dmgT > (g.pin ? 0.5 : 0.9)) { g.dmgT = 0; this.land(a, b, 'bite', 0); }
    if (thrown && playerHolds && g.t > 0.4) {
      _d.set(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z).normalize();
      b.vel.addScaledVector(_d, 7 * Math.cbrt(a.mass / b.mass)); b.stunT = 1.6;
      b.vit.wound('torso', 6, 0.02, true);
      G.sound('ex-thud', b.pos, Math.cbrt(b.mass / 60));
      this.end(); return;
    }
    // facing each other, locked
    a.face = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
    _v.set(a.pos.x + Math.sin(a.face) * (a.reach * 0.7 + b.radius), 0, a.pos.z + Math.cos(a.face) * (a.reach * 0.7 + b.radius));
    b.pos.x += (_v.x - b.pos.x) * Math.min(1, dt * 8); b.pos.z += (_v.z - b.pos.z) * Math.min(1, dt * 8);
    if (g.s >= 1) { (playerHolds ? b : a).stunT = 0; if (playerHolds) G.toast('It broke free.'); else G.toast('You broke free!'); a.stunT = 0.6; this.end(); }
    else if (g.s <= 0 && !playerHolds) { /* held under: the predator keeps its grip */ g.s = 0.02; }
  }
  /** an AI holder (a predator on the player): the player mashes to escape */
  updateAIGrapple(dt: number, mash: boolean) {
    const g = this.grapple; if (!g || g.a.isPlayer) return;
    g.s = clamp(g.s + (mash ? 0.09 : 0) - dt * 0.05 * Math.cbrt(g.a.strength / Math.max(0.1, g.b.strength)), 0, 1);
    this.updateGrapple(dt, false, false, false);
  }
  end() { if (this.grapple) { this.grapple.a.busy = 0; this.grapple.b.busy = 0; } this.grapple = null; }
}
