// Ecology AI (DESIGN.md 8, 10): every animal that is not the player decides (a few times a second) and steers (every
// frame). Herds graze, drink, flock and flee, and migrate down the river in the dry season; Wallowmaws defend their
// pools; Sawjaws ambush at the water; Vireth hunt in threes; the Kharvos patrols its outcrop and answers distress
// calls; Skirls follow the smell of death. The player's group follows orders (follow, hold, hunt, scatter, move),
// looks after its own needs, and leaves or challenges a leader it no longer trusts.
import * as THREE from 'three';
import type { Creature, Mode } from './creature';
import type { Game } from './play';
import { clamp, wrapA } from '../../core/rand';
import { tk } from '../sim/genome';

const _v = new THREE.Vector3();
const set = (c: Creature, m: Mode) => { if (c.mode !== m) { c.mode = m; c.modeT = 0; } };

/** can a sense this other animal: sight in the field of view, smell and hearing all round */
export function senses(G: Game, a: Creature, b: Creature): number {
  const d = a.dist(b), S = a.sp.senses, k = tk(a.g, 'senses', 0.8, 1.25) * (G.clock.night ? 0.6 : 1);
  const ang = Math.abs(wrapA(Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z) - a.face)) * 180 / Math.PI;
  const sneak = b.gait === 'sneak' ? 0.45 : 1, size = clamp(Math.cbrt(b.mass / 60), 0.5, 3);
  let s = 0;
  if (ang < S.fov / 2 && d < S.see * k * size * sneak * (G.clock.night && !a.g.nightsight ? 0.5 : 1)) s = 1;
  if (d < S.smell * k * 0.5 * size) s = Math.max(s, 0.8);
  if (Math.hypot(b.vel.x, b.vel.z) > b.sp.speed.trot && d < S.hear * k) s = Math.max(s, 0.9);
  return s;
}
/** how much a fears b (species memory, the individual's, relative size) */
export function fearOf(G: Game, a: Creature, b: Creature): number {
  if (b.dead || a === b || (a.group && a.group === b.group)) return 0;
  const sp = G.rel.sp[a.sp.id][b.sp.id], ind = G.rel.get(a.id, b.id);
  const eatsMe = b.sp.diet.meat > 0.5 && b.mass > a.mass * 0.2 && b.mass < a.mass * 40 ? 0.35 : 0;
  const big = b.mass > a.mass * 3 && b.sp.diet.meat > 0.5 ? 0.3 : 0;
  return clamp(sp.fear + ind.fear / 100 + eatsMe + big - sp.sym - sp.ally - (a.adult && a.strength > b.strength * 1.6 ? 0.6 : 0), 0, 1.5);
}
const prey = (G: Game, hunter: Creature, maxMass: number) => {
  let best: Creature | null = null, bs = -1;
  for (const o of G.creatures) {
    if (o.dead || o === hunter || o.group === hunter.group || o.sp.id === hunter.sp.id || o.mass > maxMass) continue;
    const d = hunter.dist(o); if (d > hunter.sp.senses.smell * 1.2) continue;
    const s = (1 / (d + 10)) * (o.adult ? 1 : 1.8) * (o.vit.health < 60 ? 1.5 : 1) * (G.rel.sp[hunter.sp.id][o.sp.id].sym > 0 ? 0 : 1);
    if (s > bs) { bs = s; best = o; }
  }
  return best;
};
const hunger = (c: Creature) => c.vit.energy < 45 || (c.vit.energy < 70 && c.st.fill < 0.2);

export function think(G: Game, c: Creature) {
  const v = c.vit, W = G.W;
  // perception: the most frightening thing sensed
  c.threat = null; c.fear = 0;
  for (const o of G.creatures) {
    if (o === c || o.dead) continue;
    const d = c.dist(o); if (d > 140) continue;
    const f = fearOf(G, c, o); if (f < 0.3) continue;
    const s = senses(G, c, o); if (!s) continue;
    const k = f * s * clamp(1.4 - d / (40 + Math.cbrt(o.mass) * 6), 0, 1.4);
    if (k > c.fear) { c.fear = k; c.threat = o; }
  }
  if (c.alarmT > 0) c.fear = Math.max(c.fear, 0.6);
  // ---- the player's group: orders first
  if (c.group === 1 && !c.isPlayer) return member(G, c);
  // the young follow their mother
  if (c.mother && !c.mother.dead && c.age < 0.25) {
    if (c.fear > 0.5 && c.threat) return flee(c, c.threat);
    if (hunger(c) && G.feed.nearCarcass(c, 25)) { set(c, 'eat'); c.food = G.feed.nearCarcass(c, 25); return; }
    set(c, 'follow'); c.target = c.mother; return;
  }
  const sp = c.sp.id;
  // ---- predators and the apex
  if (sp === 'kharvos' || sp === 'vireth' || sp === 'sawjaw' || (sp === 'rhakka' && c.group !== 1)) {
    if (c.fear > 0.7 && c.threat && c.threat.strength > c.strength) return flee(c, c.threat);
    if (v.hydration < 30) return drink(G, c);
    if (v.fatigue > 85 && G.clock.night) { set(c, 'sleep'); return; }
    const car = G.feed.nearCarcass(c, c.sp.senses.smell);
    if (hunger(c) && car && car.meat > 0) { set(c, 'eat'); c.food = car; return; }
    if (hunger(c) || (sp === 'kharvos' && G.player && c.dist(G.player) < 60 && !G.player.dead)) {
      const pack = sp === 'vireth' ? 3 : 1;
      const t = c.target && !c.target.dead && c.dist(c.target) < 160 ? c.target : prey(G, c, c.mass * (sp === 'kharvos' ? 2.5 : sp === 'sawjaw' ? 4 : 1.6) * pack);
      if (t) {
        c.target = t;
        if (sp === 'vireth') for (const o of G.creatures) if (o.group === c.group && o !== c && !o.dead) { o.target = t; }
        if (sp === 'sawjaw') { if (c.dist(t) < 12) { set(c, 'chase'); return; } set(c, 'ambush'); return; }
        set(c, c.dist(t) > 35 && senses(G, t, c) < 0.5 ? 'stalk' : 'chase'); return;
      }
    }
    if (sp === 'sawjaw') { set(c, 'ambush'); return; }
    if (sp === 'kharvos') { set(c, 'patrol'); return; }
    return wander(G, c);
  }
  // ---- scavengers
  if (sp === 'skirl') {
    if (c.fear > 0.4 && c.threat) return flee(c, c.threat);
    if (v.hydration < 35) return drink(G, c);
    const car = G.feed.nearCarcass(c, c.sp.senses.smell * 1.5, true);
    if (car && hunger(c)) { set(c, 'eat'); c.food = car; return; }
    if (G.clock.night) { set(c, 'sleep'); return; }
    return wander(G, c);
  }
  // ---- herbivores (Lofthorn, Wallowmaw, Ommuk herds)
  const brave = (sp === 'ommuk' || sp === 'wallowmaw') && c.adult;
  if (c.fear > 0.45 && c.threat) {
    if (brave && c.threat.mass < c.mass * 1.5 && (sp === 'ommuk' || W.depth(c.pos.x, c.pos.z) > 0.4 || c.dist(c.threat) < 10)) { set(c, 'chase'); c.target = c.threat; return; }
    // the herd hears one animal's alarm
    if (c.modeT > 1 || c.mode !== 'flee') for (const o of G.creatures) if (o.group === c.group && o !== c && !o.dead && o.dist(c) < 60) o.alarmT = Math.max(o.alarmT, 2.5);
    return flee(c, c.threat);
  }
  if (v.hydration < 40) return drink(G, c);
  if (v.fatigue > 75 && G.clock.night) { set(c, 'sleep'); return; }
  if (v.energy < 80 || c.st.fill < 0.5) {
    const kind = sp === 'lofthorn' ? (Math.random() < 0.5 ? 'leaf' : 'grass') : 'grass';
    const p = G.flora.nearest(c.pos.x, c.pos.z, kind, 70) ?? G.flora.nearest(c.pos.x, c.pos.z, kind === 'grass' ? 'leaf' : 'grass', 90);
    if (p) { set(c, kind === 'leaf' ? 'browse' : 'graze'); c.food = p; return; }
  }
  // migration: in the dry season the herds walk down the river to the lake
  const L = W.lake, dry = G.clock.season === 'dry';
  if (sp === 'lofthorn') c.home.set(dry ? L.x : W.riverX(140) + 40, 0, dry ? L.z - 40 : 140);
  return wander(G, c);
}

function member(G: Game, c: Creature) {
  const P = G.player, o = c.order, v = c.vit;
  if (!P || P.dead) return wander(G, c);
  // loyalty: low bond leaves, or challenges a weaker leader
  if (c.bond < 20 && c.adult) { set(c, 'leave'); return; }
  if (c.bond < 35 && c.adult && c.strength > P.strength * 0.95 && c.mode !== 'challenge' && Math.random() < 0.02) { set(c, 'challenge'); c.target = P; G.toast(`${c.sp.name} ${c.id.split('-')[1]} challenges you!`); return; }
  if (c.mode === 'challenge') return;
  if (o?.kind === 'scatter' && o.t > 0) { c.goal = _v.copy(c.pos).sub(P.pos).setY(0).normalize().multiplyScalar(40).add(c.pos).clone(); set(c, 'flee'); return; }
  if (o?.kind === 'hunt' && o.target && !o.target.dead) { c.target = o.target; set(c, 'chase'); return; }
  if (c.fear > 0.8 && c.threat && c.threat.strength > c.strength * 2) return flee(c, c.threat);
  // own needs, near the leader
  if (v.hydration < 28 && (o?.kind !== 'hold')) return drink(G, c);
  if (hunger(c)) {
    const car = G.feed.nearCarcass(c, 45);
    if (car) { set(c, 'eat'); c.food = car; return; }
    if (c.sp.diet.plant > 0.3) { const p = G.flora.nearest(c.pos.x, c.pos.z, c.sp.diet.plant > 0.8 ? 'grass' : 'fruit', 40); if (p) { set(c, c.sp.diet.plant > 0.8 ? 'graze' : 'browse'); c.food = p; return; } }
  }
  if (P.sleeping) { set(c, 'sleep'); return; }
  if (o?.kind === 'hold' || o?.kind === 'move') { set(c, 'hold'); c.goal = o.at?.clone() ?? c.pos.clone(); return; }
  set(c, 'follow'); c.target = P;
}
function flee(c: Creature, t: Creature) { set(c, 'flee'); c.threat = t; c.goal = null; }
function drink(G: Game, c: Creature) {
  if (c.mode === 'drink' && c.goal) return;
  const s = G.W.nearestShore(c.pos.x, c.pos.z, 160);
  if (s) { set(c, 'drink'); c.goal = s; } else wander(G, c);
}
function wander(G: Game, c: Creature) {
  if (c.mode !== 'wander' || !c.goal || c.dist(c.goal) < 4 || c.modeT > 25) {
    set(c, 'wander');
    // herds keep together: wander round the group's centre, pulled toward home
    const ctr = groupCentre(G, c) ?? c.home;
    const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * (c.group ? 18 : 40);
    c.goal = new THREE.Vector3(ctr.x * 0.7 + c.home.x * 0.3 + Math.sin(a) * r, 0, ctr.z * 0.7 + c.home.z * 0.3 + Math.cos(a) * r);
    c.goal.x = clamp(c.goal.x, 12, 588); c.goal.z = clamp(c.goal.z, 12, 588);
    if (G.W.depth(c.goal.x, c.goal.z) > 0.5 && !c.sp.aquatic) c.goal.copy(c.home);
  }
}
function groupCentre(G: Game, c: Creature) {
  if (!c.group) return null;
  let x = 0, z = 0, n = 0;
  for (const o of G.creatures) if (o.group === c.group && !o.dead) { x += o.pos.x; z += o.pos.z; n++; }
  return n ? _v.set(x / n, 0, z / n).clone() : null;
}

/** every frame: turn the mode into a desired velocity and gait, and act when in reach */
export function steer(G: Game, c: Creature, dt: number) {
  c.modeT += dt;
  const w = c.want.set(0, 0, 0);
  const to = (p: { x: number; z: number }, gait: Creature['gait'], stop = 1.5) => {
    const dx = p.x - c.pos.x, dz = p.z - c.pos.z, d = Math.hypot(dx, dz);
    c.gait = gait;
    if (d < stop) return d;
    const sp = c.topSpeed(gait) * clamp((d - stop) / 3, 0.2, 1);
    w.set(dx / d * sp, 0, dz / d * sp);
    return d;
  };
  switch (c.mode) {
    case 'flee': {
      const t = c.threat;
      if (t && !t.dead) { _v.copy(c.pos).sub(t.pos).setY(0).normalize(); const ctr = groupCentre(G, c); if (ctr) _v.add(ctr.sub(c.pos).setY(0).normalize().multiplyScalar(0.4)); _v.normalize().multiplyScalar(c.topSpeed('run')); w.copy(_v); c.gait = 'run'; }
      else if (c.goal) to(c.goal, 'run');
      if (c.modeT > 6 && c.fear < 0.3) c.mode = 'idle';
      break;
    }
    case 'drink': {
      if (!c.goal) break;
      const d = to(c.goal, c.vit.hydration < 15 ? 'trot' : 'walk', 1.2);
      if (d < 2) { c.face = Math.atan2(G.W.riverX(c.pos.z) - c.pos.x, 0) || c.face; G.feed.drink(c, dt); if (c.vit.hydration > 95) c.mode = 'idle'; }
      break;
    }
    case 'graze': case 'browse': {
      const p = c.food as { x: number; z: number } | null;
      if (!p) { c.mode = 'idle'; break; }
      const d = to(p, 'walk', c.reach * 0.8 + (c.mode === 'graze' ? 1.5 : 0.6));
      if (d < c.reach + 2.2) { if (!G.feed.graze(c, p as never, dt)) c.mode = 'idle'; }
      if (c.vit.energy > 92 && c.st.fill > 0.8) c.mode = 'idle';
      break;
    }
    case 'eat': {
      const car = c.food as { c: Creature; meat: number } | null;
      if (!car || car.meat <= 0) { c.mode = 'idle'; break; }
      const d = to(car.c.pos, 'walk', c.reach + car.c.radius * 0.8);
      if (d < c.reach + car.c.radius + 1) G.feed.aiEat(c, car as never, dt);
      if (c.st.fill > 0.95) c.mode = 'idle';
      break;
    }
    case 'stalk': case 'chase': {
      const t = c.target;
      if (!t || t.dead) { c.mode = 'idle'; c.target = null; break; }
      const d = c.dist(t);
      if (c.mode === 'stalk') { to(t.pos, 'sneak', 2); if (d < 25 || senses(G, t, c) > 0.5) set(c, 'chase'); break; }
      // pack flanking: the second and third come from the sides
      _v.copy(t.pos);
      if (c.sp.id === 'vireth' || (c.group === 1 && G.player?.g.tactics)) { const k = (parseInt(c.id.split('-')[1]) % 3) - 1; _v.x += Math.cos(t.face) * k * 4; _v.z -= Math.sin(t.face) * k * 4; }
      to(_v, d < 30 ? 'run' : 'trot', c.reach * 0.6 + t.radius);
      if (d < c.reach + t.radius + 0.6 && c.attackCd <= 0 && c.vit.stamina > 5) G.combat.ai(c, t);
      if (c.modeT > 30 && d > 40) { c.mode = 'idle'; c.target = null; }
      if (c.vit.stamina < 3 && d > 15) c.mode = 'idle';
      break;
    }
    case 'challenge': {
      const t = c.target;
      if (!t || t.dead) { c.mode = 'follow'; break; }
      const d = to(t.pos, 'trot', c.reach + t.radius);
      if (d < c.reach + t.radius + 0.6 && c.attackCd <= 0) G.combat.ai(c, t, true);
      break;
    }
    case 'ambush': {
      // wait in the deepest water near home, eyes up; strike what comes to drink
      if (!c.goal || c.modeT > 60) { set(c, 'ambush'); c.goal = c.home.clone(); }
      to(c.goal, 'swim', 2);
      for (const o of G.creatures) if (!o.dead && o !== c && o.sp.id !== c.sp.id && o.mass < c.mass * 4 && c.dist(o) < 9 && (o.mode === 'drink' || G.W.depth(o.pos.x, o.pos.z) > 0.1)) { c.target = o; set(c, 'chase'); }
      break;
    }
    case 'patrol': {
      const oc = G.W.outcrops[0];
      if (!c.goal || c.dist(c.goal) < 6 || c.modeT > 40) { c.modeT = 0; const a = Math.random() * 6.28; c.goal = new THREE.Vector3(oc.x + Math.sin(a) * 70, 0, oc.z + Math.cos(a) * 70); }
      to(c.goal, 'walk', 3);
      break;
    }
    case 'follow': {
      const t = c.target;
      if (!t || t.dead) { c.mode = 'idle'; break; }
      // a loose ring behind the leader
      const k = parseInt(c.id.split('-')[1]) % 6, a = t.face + Math.PI + (k - 2.5) * 0.45, r = 3 + t.radius + (k % 3) * 2;
      _v.set(t.pos.x + Math.sin(a) * r, 0, t.pos.z + Math.cos(a) * r);
      const d = c.dist(_v);
      to(_v, d > 25 ? 'run' : d > 8 ? 'trot' : 'walk', 1.2);
      break;
    }
    case 'hold': if (c.goal) to(c.goal, c.dist(c.goal) > 15 ? 'trot' : 'walk', 1.5); break;
    case 'leave': {
      const P = G.player;
      if (P) { _v.copy(c.pos).sub(P.pos).setY(0).normalize().multiplyScalar(c.topSpeed('walk')); w.copy(_v); c.gait = 'walk'; if (c.dist(P) > 70) { c.group = 0; G.toast(`${c.sp.name} ${c.id.split('-')[1]} has left the group.`); c.mode = 'wander'; } }
      break;
    }
    case 'sleep': c.sleeping = true; if (c.modeT > 40 && (!G.clock.night || c.vit.fatigue < 10)) { c.mode = 'idle'; } break;
    case 'wander': if (c.goal) to(c.goal, 'walk', 2); break;
    default: break;
  }
  if (c.mode !== 'sleep') c.sleeping = false;
  // keep out of deep water unless at home there
  if (!c.sp.aquatic && c.mode !== 'drink' && G.W.depth(c.pos.x + w.x, c.pos.z + w.z) > c.height * 0.8 && c.mode !== 'flee') { w.multiplyScalar(-0.5); }
}
