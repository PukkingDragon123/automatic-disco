// The people and machines of the asteroid base (sim.ts calls these each fixed tick). Pure rules, no three.js.
//
// CREW   needs first: AIR (each breathes from the floor tile they stand on; under 0.18 they suffocate, under 0.3 they
//        go looking for better air), HUNGER (a meal from the stores at the mess table or the lander), REST (a berth in a
//        bunk, else the lander floor), HEALTH (heals on air and food; faster on a med bed in a working medbay) and
//        MORALE (drifts with the needs and the crew's traits; low morale slows work). Then the job picker scores every
//        open job by priority, the worker's matching stat and walking distance (one breadth-first search a decision):
//        build sites, room decks, drone assembly, tending racks, hauling heaps to storage, digging marked rock, research.
//        A job is claimed (base.claims) so two never take the same one.
// DRONES miners dig marked rock at 1.6x a good digger, haulers carry up to three heaps a trip; both run on a battery and
//        go back to their bay to recharge.
import { N, K, HARD, DIGGABLE } from './grid';
import { BUILD, DRONES } from '../data/build';
import { CREW_SHEET, type Stat, type TraitK } from '../data/crew';
import type { Mat } from '../data/res';
import { traitK, type Base, type Crew, type Drone, type Building, type Pile } from './sim';

export type TaskK = 'dig' | 'build' | 'deck' | 'assemble' | 'tend' | 'research' | 'haul' | 'eat' | 'sleep' | 'breathe' | 'heal' | 'idle' | 'charge';
export interface Task {
  k: TaskK;
  /** walking to the spot, then working there */
  phase: 'go' | 'work';
  /** the tile the job is about (the dig face, the heap, the machine's origin) */
  target: number;
  /** the building or room id when the job is on one (-1 none) */
  b: number;
  /** where the worker stands while working */
  stand: number;
  /** work timer (s) */
  t: number;
  /** the claim held ('' none) */
  claim: string;
  /** haul: 0 = to the heap, 1 = to storage; sleep: the berth (0/1) */
  leg: number;
  /** seconds to the next work event (dust, sparks) */
  fx: number;
  /** haul (drones): heaps picked up this trip */
  n: number;
}
/** what a task reads as on a crew card */
export function taskLabel(b: Base, t: Task | null, carry: Pile | null): string {
  if (!t) return 'IDLE';
  const bn = () => { const q = b.bld(t.b); return q ? (q.def === 'pod' ? 'LANDER' : BUILD[q.def].name) : ''; };
  switch (t.k) {
    case 'dig': return t.phase === 'go' ? 'TO THE DIG FACE' : 'DIGGING';
    case 'build': return (t.phase === 'go' ? 'TO BUILD ' : 'BUILDING ') + bn();
    case 'deck': return t.phase === 'go' ? 'TO LAY DECK' : 'LAYING DECK';
    case 'assemble': return 'ASSEMBLING A DRONE';
    case 'tend': return 'TENDING THE RACKS';
    case 'research': return 'RESEARCHING';
    case 'haul': return carry ? `HAULING ${carry.mat.toUpperCase()}` : 'TO A HEAP';
    case 'eat': return t.phase === 'go' ? 'GOING TO EAT' : 'EATING';
    case 'sleep': return t.phase === 'go' ? 'GOING TO SLEEP' : 'ASLEEP';
    case 'breathe': return 'GASPING FOR AIR';
    case 'heal': return 'IN THE MED BED';
    case 'charge': return 'CHARGING';
    default: return 'IDLE';
  }
}

// ---------------------------------------------------------------- tuning (per second of base time)
/** m3 of air a person breathes */
export const BREATH = 0.016;
/** hunger 0..100: a meal (-60) every three minutes */
export const HUNGER = 100 / 300;
/** energy 100..0 over seven minutes awake */
const TIRE = 100 / 420;
export const MEAL = 60;
const WALK = 1.3;
const SUFFOCATE = 0.18, SEEK_AIR = 0.3;

// ---------------------------------------------------------------- search (shared buffers: use the result at once)
const D = new Int32Array(N * N), P = new Int32Array(N * N), Q = new Int32Array(N * N);
/** breadth-first distances over walkable tiles from tile `from` (the start itself may be blocked) */
function bfs(b: Base, from: number, max = 4096) {
  D.fill(-1); D[from] = 0; P[from] = -1;
  let h = 0, tl = 0; Q[tl++] = from;
  while (h < tl) {
    const i = Q[h++], d = D[i]; if (d >= max) continue;
    const x = i % N;
    const nb = [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N];
    for (const j of nb) {
      if (j < 0 || j >= N * N || D[j] >= 0 || !b.walkable(j)) continue;
      D[j] = d + 1; P[j] = i; Q[tl++] = j;
    }
  }
}
/** the path (tiles after the start) to tile `to` from the last bfs */
function pathTo(to: number): number[] {
  const out: number[] = [];
  if (D[to] <= 0) return out;
  for (let i = to; i >= 0 && P[i] !== -1; i = P[i]) out.push(i);
  return out.reverse();
}
const tileOf = (p: { x: number; y: number }) => Math.floor(p.y) * N + Math.floor(p.x);
/** the nearest walkable tile next to a footprint by the last bfs (-1 none) */
function bestAccess(b: Base, fp: { x: number; y: number; w: number; h: number }): number {
  let best = -1, bd = 1e9;
  for (const j of b.access(fp)) if (D[j] >= 0 && D[j] < bd) { bd = D[j]; best = j; }
  return best;
}
/** the nearest walkable neighbour of a rock tile by the last bfs */
function bestFace(b: Base, i: number): number {
  let best = -1, bd = 1e9; const nb: number[] = [];
  for (const j of b.grid.nb4(i, nb)) if (D[j] >= 0 && D[j] < bd && b.walkable(j)) { bd = D[j]; best = j; }
  return best;
}
function mk(k: TaskK, target: number, stand: number, bId = -1, claim = ''): Task {
  return { k, phase: 'go', target, b: bId, stand, t: 0, claim, leg: 0, fx: 0, n: 1 };
}

// ---------------------------------------------------------------- crew stats
const lvl = (c: Crew, s: Stat) => CREW_SHEET[c.id].stats[s];
const sk = (n: number) => 0.4 + 0.2 * n; // stat 3 = 1.0
function moodK(c: Crew) { return (c.mood < 25 ? 0.75 : c.mood > 75 ? 1.1 : 1) * (c.health < 30 ? 0.6 : 1); }
/** work rate for a stat (1.0 = a level-3 hand in fair spirits) */
export function workRate(c: Crew, s: Stat, tr?: keyof TraitK) {
  return sk(lvl(c, s)) * (1 + traitK(c.id, 'work') + (tr ? traitK(c.id, tr) : 0)) * moodK(c);
}
export function walkSpeed(c: Crew) {
  return WALK * (0.85 + 0.05 * lvl(c, 'fit')) * (1 + traitK(c.id, 'walk')) * (c.carry ? 0.85 : 1) * (c.health < 30 ? 0.7 : 1);
}
const owner = (c: Crew) => 'c:' + c.id;
const downer = (d: Drone) => 'x:' + d.id;

function claim(b: Base, key: string, who: string) { const h = b.claims.get(key); if (h && h !== who) return false; b.claims.set(key, who); return true; }
function release(b: Base, t: Task | null, who: string) { if (t?.claim && b.claims.get(t.claim) === who) b.claims.delete(t.claim); }
/** put a carried heap down on the tile (merging with a heap of the same stuff) */
function dropCarry(b: Base, who: { carry: Pile | null; x: number; y: number }) {
  const p = who.carry; if (!p || p.n <= 0) { who.carry = null; return; }
  let i = tileOf(who);
  const nb: number[] = [];
  const ok = (j: number) => b.grid.kind[j] === K.FLOOR && b.grid.occ[j] < 0 && (!b.piles.has(j) || b.piles.get(j)!.mat === p.mat);
  if (!ok(i)) { const alt = b.grid.nb4(i, nb).find(ok); if (alt === undefined) { who.carry = null; return; } i = alt; }
  const q = b.piles.get(i);
  if (q) q.n += p.n; else b.piles.set(i, { mat: p.mat, n: p.n });
  who.carry = null;
  b.grid.version++;
}
/** storage drop points: the lander and finished storage racks */
function storeSpot(b: Base): { at: number; bld: Building } | null {
  let best: { at: number; bld: Building } | null = null, bd = 1e9;
  for (const q of b.buildings) {
    if (!(q.def === 'pod' || (q.def === 'storage_rack' && q.done))) continue;
    const a = bestAccess(b, q); if (a >= 0 && D[a] < bd) { bd = D[a]; best = { at: a, bld: q }; }
  }
  return best;
}
function hasRoom(b: Base, m: Mat) { return b.caps()[m] - b.res[m] > 1; }

// ---------------------------------------------------------------- validity
function valid(b: Base, t: Task, carry: Pile | null): boolean {
  const g = b.grid;
  switch (t.k) {
    case 'dig': return g.mark[t.target] === 1 && DIGGABLE(g.kind[t.target]);
    case 'build': { const q = b.bld(t.b); return !!q && !q.done; }
    case 'deck': { const r = b.rooms.find((q) => q.id === t.b); return !!r && !r.done; }
    case 'assemble': { const q = b.bld(t.b); return !!q && q.order?.stage === 'assemble'; }
    case 'tend': case 'research': case 'heal': { const q = b.bld(t.b); return !!q && q.done; }
    case 'haul': return t.leg === 1 ? !!carry : b.piles.has(t.target);
    case 'charge': return !!b.bld(t.b);
    default: return true;
  }
}

// ---------------------------------------------------------------- crew: deciding
export function thinkCrew(b: Base, c: Crew) {
  c.think = 0;
  const g = b.grid, here = tileOf(c), me = owner(c);
  const t = c.task;
  if (t && !valid(b, t, c.carry)) { drop(b, c); }
  bfs(b, here);
  const air = g.o2[here];
  const needTask = c.task && (c.task.k === 'breathe' || c.task.k === 'eat' || c.task.k === 'sleep' || c.task.k === 'heal');
  // -- needs (override jobs)
  if (air < SEEK_AIR && c.task?.k !== 'breathe') {
    let best = -1, bv = air + 0.15;
    for (let i = 0; i < N * N; i++) if (D[i] >= 0 && D[i] < 40) { const v = g.o2[i] - D[i] * 0.01; if (v > bv) { bv = v; best = i; } }
    if (best >= 0 && best !== here) return assign(b, c, mk('breathe', best, best));
  }
  if (!needTask) {
    const urgent = c.hunger > 85 || c.energy < 12;
    const busy = c.task && c.task.phase === 'work' && c.task.k !== 'idle';
    if (b.res.food >= 1 && (c.hunger > 85 || (c.hunger > 62 && !busy))) { const e = eatTask(b, c); if (e) return assign(b, c, e); }
    if (c.energy < 12 || (c.energy < 24 && (!busy || urgent))) { const s = sleepTask(b, c); if (s) return assign(b, c, s); }
    if (c.health < 45) { const h = healTask(b, c); if (h) return assign(b, c, h); }
  }
  if (c.task && c.task.k !== 'idle') return;
  // -- jobs
  let best: Task | null = null, bs = -1e9;
  const consider = (task: Task, score: number) => { if (score > bs) { bs = score; best = task; } };
  const dist = (i: number) => D[i];
  for (const q of b.buildings) {
    if (q.def === 'pod') continue;
    if (!q.done) {
      const key = 'b:' + q.id; if (b.claims.has(key) && b.claims.get(key) !== me) continue;
      const a = bestAccess(b, q); if (a < 0) continue;
      consider(mk('build', q.y * N + q.x, a, q.id, key), 6 + 0.3 * lvl(c, 'build') - dist(a) * 0.06);
      continue;
    }
    if (q.def === 'drone_bay' && q.order?.stage === 'assemble') {
      const key = 'a:' + q.id; if (b.claims.has(key)) continue;
      const a = bestAccess(b, q); if (a < 0) continue;
      consider(mk('assemble', q.y * N + q.x, a, q.id, key), 6 + 0.35 * lvl(c, 'tech') - dist(a) * 0.06);
    } else if (q.def === 'hydroponics' && q.tend < 0.55) {
      const key = 't:' + q.id; if (b.claims.has(key)) continue;
      const a = bestAccess(b, q); if (a < 0) continue;
      consider(mk('tend', q.y * N + q.x, a, q.id, key), 5 + (q.tend < 0.1 ? 1.2 : 0) + 0.35 * lvl(c, 'grow') - dist(a) * 0.06);
    } else if (q.def === 'lab_bench') {
      const key = 'l:' + q.id; if (b.claims.has(key)) continue;
      const a = bestAccess(b, q); if (a < 0) continue;
      // a spare-hands job, but the work in front when the objective is research (else digging and hauling, which never
      // run out, kept every bench empty: balance runs stalled at SURVEY for an hour)
      consider(mk('research', q.y * N + q.x, a, q.id, key), (b.goalNow()?.check.k === 'research' ? 4.7 : 1.6) + 0.3 * lvl(c, 'tech') - dist(a) * 0.04);
    }
  }
  for (const r of b.rooms) {
    if (r.done) continue;
    const key = 'r:' + r.id; if (b.claims.has(key)) continue;
    let st = -1, sd = 1e9;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const i = y * N + x; if (D[i] >= 0 && D[i] < sd) { sd = D[i]; st = i; } }
    if (st < 0) continue;
    consider(mk('deck', st, st, r.id, key), 5 + 0.25 * lvl(c, 'build') - sd * 0.06);
  }
  // heaps: worth more when that stock runs low
  for (const [i, p] of b.piles) {
    const key = 'p:' + i; if (b.claims.has(key) || D[i] < 0 || !hasRoom(b, p.mat)) continue;
    const low = b.res[p.mat] < 25 ? 1 : 0, inRoom = g.room[i] >= 0 ? 1 : 0;
    consider(mk('haul', i, i, -1, key), 5 + low + inRoom + 0.05 * lvl(c, 'fit') - D[i] * 0.05);
  }
  // dig marks: reachable faces only
  for (let i = 0; i < N * N; i++) {
    if (g.mark[i] !== 1 || !DIGGABLE(g.kind[i])) continue;
    const key = 'd:' + i; if (b.claims.has(key)) continue;
    const f = bestFace(b, i); if (f < 0) continue;
    const kindBias = g.kind[i] === K.ICE && b.res.ice < 10 ? 0.6 : 0;
    consider(mk('dig', i, f, -1, key), 4 + kindBias + 0.3 * lvl(c, 'dig') - D[f] * 0.05);
  }
  if (best) return assign(b, c, best);
  // nothing to do: loiter near the lander
  if (!c.task) {
    const pod = b.podB(); let at = here;
    if (pod) { const opts = b.access(pod).filter((j) => D[j] >= 0); if (opts.length && b.R() < 0.6) at = opts[Math.floor(b.R() * opts.length)]; }
    assign(b, c, mk('idle', at, at));
    c.task!.t = -(3 + b.R() * 4);
  }
}
function eatTask(b: Base, c: Crew): Task | null {
  // a mess table in a working mess first, any table next, the lander last
  let best: Task | null = null, bd = 1e9;
  for (const q of b.buildings) {
    if (!q.done || !(q.def === 'mess_table' || q.def === 'pod')) continue;
    const a = bestAccess(b, q); if (a < 0) continue;
    const r = b.roomOf(q.y * N + q.x), bonus = q.def === 'mess_table' ? (r && r.type === 'mess' && b.roomWorks(r) ? 18 : 8) : 0;
    if (D[a] - bonus < bd) { bd = D[a] - bonus; best = mk('eat', q.y * N + q.x, a, q.id); }
  }
  return best;
}
function sleepTask(b: Base, c: Crew): Task | null {
  const me = owner(c);
  let best: Task | null = null, bd = 1e9;
  for (const q of b.buildings) {
    if (!q.done || q.def !== 'bunk') continue;
    for (let k = 0; k < 2; k++) {
      const key = `s:${q.id}:${k}`; if (b.claims.has(key) && b.claims.get(key) !== me) continue;
      const a = bestAccess(b, q); if (a < 0) continue;
      if (D[a] < bd) { bd = D[a]; best = mk('sleep', q.y * N + q.x, a, q.id, key); best.leg = k; }
      break;
    }
  }
  if (best) return best;
  const pod = b.podB(); if (!pod) return null;
  const a = bestAccess(b, pod); return a >= 0 ? mk('sleep', pod.y * N + pod.x, a, pod.id) : null;
}
function healTask(b: Base, c: Crew): Task | null {
  const me = owner(c);
  for (const q of b.buildings) {
    if (!q.done || q.def !== 'med_bed') continue;
    const key = 'h:' + q.id; if (b.claims.has(key) && b.claims.get(key) !== me) continue;
    const a = bestAccess(b, q); if (a >= 0) return mk('heal', q.y * N + q.x, a, q.id, key);
  }
  return null;
}
function assign(b: Base, c: Crew, t: Task) {
  const me = owner(c);
  if (c.task && c.task !== t) drop(b, c);
  if (t.claim && !claim(b, t.claim, me)) return;
  c.task = t;
  c.path = pathTo(t.stand);
  if (t.stand === tileOf(c)) c.path = [];
  else if (!c.path.length) { release(b, t, me); c.task = null; }
}
/** give up the current task (claims released, a carried heap set down) */
function drop(b: Base, c: Crew) {
  release(b, c.task, owner(c));
  if (c.carry) dropCarry(b, c);
  c.task = null; c.path = [];
}

// ---------------------------------------------------------------- moving (crew and drones)
function walk(b: Base, a: { x: number; y: number; path: number[]; facing: number }, dt: number, speed: number): boolean {
  let left = speed * dt;
  while (left > 0 && a.path.length) {
    const p = a.path[0];
    if (!b.walkable(p)) return false;
    const tx = (p % N) + 0.5, ty = Math.floor(p / N) + 0.5, dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
    if (d > 1e-4) a.facing = Math.atan2(dx, dy);
    if (d <= left) { a.x = tx; a.y = ty; left -= d; a.path.shift(); }
    else { a.x += (dx / d) * left; a.y += (dy / d) * left; left = 0; }
  }
  return true;
}
function faceTile(a: { x: number; y: number; facing: number }, i: number, w = 1, h = 1) {
  const tx = (i % N) + w / 2, ty = Math.floor(i / N) + h / 2, dx = tx - a.x, dy = ty - a.y;
  if (Math.abs(dx) + Math.abs(dy) > 0.05) a.facing = Math.atan2(dx, dy);
}

// ---------------------------------------------------------------- crew: living and working
function needs(b: Base, c: Crew, dt: number) {
  const g = b.grid, i = tileOf(c), sleeping = c.task?.k === 'sleep' && c.task.phase === 'work';
  const air = g.o2[i];
  g.o2[i] = Math.max(0, air - BREATH * (1 + traitK(c.id, 'breath')) * (sleeping ? 0.7 : 1) * dt);
  const cook = b.crew.some((o) => o.alive && CREW_SHEET[o.id].traits.includes('cook')) ? -0.1 : 0;
  const ownEat = CREW_SHEET[c.id].traits.includes('cook') ? 0 : traitK(c.id, 'eat');
  c.hunger = Math.min(100, c.hunger + dt * HUNGER * (1 + ownEat + cook) * (sleeping ? 0.5 : 1));
  if (!sleeping) c.energy = Math.max(0, c.energy - dt * TIRE * (1 + traitK(c.id, 'tire')));
  let hurt = 0;
  if (air < SUFFOCATE) hurt += 3.6 - 0.3 * lvl(c, 'fit');
  if (c.hunger >= 100) hurt += 0.25;
  if (c.energy <= 0) hurt += 0.05;
  if (hurt > 0) c.health -= hurt * dt;
  else if (air >= 0.4) {
    const bed = c.task?.k === 'heal' && c.task.phase === 'work';
    const medbay = bed && (() => { const r = b.roomOf(c.task!.target); return !!r && r.type === 'medbay' && b.roomWorks(r); })();
    c.health = Math.min(100, c.health + dt * 0.08 * (1 + traitK(c.id, 'heal')) * (bed ? (medbay ? 4 : 2) : 1));
  }
  // morale
  let drift = 0.6;
  if (c.hunger > 80) drift -= 3; if (c.energy < 15) drift -= 3; if (air < 0.4) drift -= 6; if (c.health < 50) drift -= 2;
  const own = traitK(c.id, 'mood');
  if (drift < 0 && own < 0) drift *= 1 - own;
  for (const o of b.crew) if (o !== c && o.alive) drift += traitK(o.id, 'crewMood');
  c.mood = Math.max(own > 0 ? 40 : 0, Math.min(100, c.mood + (drift / 60) * dt));
  if (c.health <= 0) b.kill(c, air < SUFFOCATE ? 'SUFFOCATED' : c.hunger >= 100 ? 'STARVED' : 'COLLAPSED');
}
function fx(b: Base, t: Task, dt: number, i: number, what: 'dig' | 'build' | 'tend' | 'haul') {
  t.fx -= dt; if (t.fx > 0) return;
  t.fx = 0.45; b.events.push({ k: 'work', i, what });
}
export function stepCrew(b: Base, c: Crew, dt: number) {
  needs(b, c, dt);
  if (!c.alive) return;
  const t = c.task;
  if (!t) { c.act = 'idle'; c.idleT += dt; return; }
  if (c.path.length) {
    if (!walk(b, c, dt, walkSpeed(c))) { drop(b, c); c.think = 99; return; }
    c.act = c.carry ? 'carry' : 'walk';
    if (c.path.length) return;
  }
  if (t.phase === 'go') { t.phase = 'work'; t.t = t.t < 0 ? t.t : 0; }
  c.idleT = t.k === 'idle' ? c.idleT + dt : 0;
  const g = b.grid, me = owner(c);
  const done = () => { release(b, t, me); c.task = null; c.think = 99; };
  switch (t.k) {
    case 'dig': {
      if (!valid(b, t, null)) return done();
      faceTile(c, t.target); c.act = 'dig';
      t.t += dt * workRate(c, 'dig', 'dig');
      fx(b, t, dt, t.target, 'dig');
      if (t.t >= HARD[g.kind[t.target]]) { b.finishDig(t.target); done(); }
      return;
    }
    case 'build': {
      const q = b.bld(t.b); if (!q) return done();
      faceTile(c, q.y * N + q.x, q.w, q.h); c.act = 'build';
      fx(b, t, dt, q.y * N + q.x, 'build');
      if (b.workBuild(q, dt * workRate(c, 'build', 'build'))) done();
      return;
    }
    case 'deck': {
      const r = b.rooms.find((q) => q.id === t.b); if (!r) return done();
      c.act = 'build'; fx(b, t, dt, t.target, 'build');
      if (b.workRoom(r, dt * workRate(c, 'build', 'build'))) done();
      return;
    }
    case 'assemble': {
      const q = b.bld(t.b); if (!q || !q.order) return done();
      faceTile(c, q.y * N + q.x, q.w, q.h); c.act = 'assemble';
      fx(b, t, dt, q.y * N + q.x, 'build');
      q.order.work += dt * workRate(c, 'tech', 'research');
      if (q.order.work >= DRONES[q.order.kind].assemble) { b.finishDrone(q); done(); }
      return;
    }
    case 'tend': {
      const q = b.bld(t.b); if (!q) return done();
      faceTile(c, q.y * N + q.x, q.w, q.h); c.act = 'tend';
      fx(b, t, dt, q.y * N + q.x, 'tend');
      t.t += dt;
      if (t.t >= 5) { q.tend = 1; q.growK = 0.7 + 0.15 * lvl(c, 'grow') + traitK(c.id, 'grow'); done(); }
      return;
    }
    case 'research': {
      const q = b.bld(t.b); if (!q) return done();
      faceTile(c, q.y * N + q.x); c.act = 'research';
      const r = b.roomOf(q.y * N + q.x), lab = r && r.type === 'lab' && b.roomWorks(r) ? 1.5 : 1;
      b.res.data += dt * 0.1 * workRate(c, 'tech', 'research') * lab * (b.flow.eff > 0 ? 1 : 0.3);
      t.t += dt;
      if (t.t > 40) done();
      return;
    }
    case 'haul': {
      if (t.leg === 0) {
        const p = b.piles.get(t.target); if (!p) return done();
        c.act = 'pickup'; t.t += dt;
        if (t.t < 0.8) return;
        fx(b, t, 0, t.target, 'haul');
        const take = Math.min(p.n, 40);
        c.carry = { mat: p.mat, n: take }; p.n -= take;
        if (p.n <= 0) b.piles.delete(t.target);
        b.grid.version++;
        release(b, t, me); t.claim = '';
        bfs(b, tileOf(c));
        const s = storeSpot(b);
        if (!s) { dropCarry(b, c); return done(); }
        t.leg = 1; t.stand = s.at; t.b = s.bld.id; t.t = 0; t.phase = 'go';
        c.path = pathTo(s.at);
        return;
      }
      const q = b.bld(t.b); if (q) faceTile(c, q.y * N + q.x, q.w, q.h);
      c.act = 'drop'; t.t += dt;
      if (t.t < 0.6) return;
      if (c.carry) { const left = b.store(c.carry); c.carry.n = left; if (left > 0) dropCarry(b, c); else c.carry = null; }
      fx(b, t, 0, tileOf(c), 'haul');
      return done();
    }
    case 'eat': {
      const q = b.bld(t.b); if (q) faceTile(c, q.y * N + q.x, q.w, q.h);
      c.act = 'eat'; t.t += dt;
      if (t.t < 6) return;
      if (b.res.food >= 1) {
        b.res.food -= 1;
        c.hunger = Math.max(0, c.hunger - MEAL);
        const r = q ? b.roomOf(q.y * N + q.x) : null;
        c.mood = Math.min(100, c.mood + (q && q.def === 'mess_table' ? (r && r.type === 'mess' && b.roomWorks(r) ? 15 : 6) : 2));
      }
      return done();
    }
    case 'sleep': {
      const q = b.bld(t.b);
      c.act = 'sleep';
      const r = q ? b.roomOf(q.y * N + q.x) : null;
      const quarters = !!q && q.def === 'bunk' && !!r && r.type === 'quarters' && b.roomWorks(r);
      const rate = q && q.def === 'bunk' ? (quarters ? 100 / 34 : 100 / 45) : 100 / 80;
      c.energy = Math.min(100, c.energy + dt * rate);
      if (c.energy >= 97 || (g.o2[tileOf(c)] < SEEK_AIR && c.health < 70)) { if (quarters) c.mood = Math.min(100, c.mood + 10); done(); }
      return;
    }
    case 'heal': {
      c.act = 'heal';
      if (c.health >= 95) done();
      return;
    }
    case 'breathe': {
      c.act = 'gasp'; t.t += dt;
      if (t.t > 3 || g.o2[tileOf(c)] > 0.7) done();
      return;
    }
    case 'idle': {
      c.act = 'idle'; t.t += dt;
      if (t.t > 0) { c.task = null; c.think = 99; }
      return;
    }
  }
}

// ---------------------------------------------------------------- drones
const DRONE_WALK = { miner: 1.05, hauler: 1.5 };
export function thinkDrone(b: Base, d: Drone) {
  d.think = 0;
  const me = downer(d);
  if (d.task && !valid(b, d.task, d.carry)) dropDrone(b, d);
  const bay = b.bld(d.bay);
  const here = tileOf(d);
  if (d.task && d.task.k !== 'idle') { if (!(d.task.k !== 'charge' && d.battery < 0.12)) return; }
  bfs(b, here);
  const assignD = (t: Task) => {
    if (d.task && d.task !== t) dropDrone(b, d);
    if (t.claim && !claim(b, t.claim, me)) return;
    d.task = t; d.path = t.stand === here ? [] : pathTo(t.stand);
    if (t.stand !== here && !d.path.length) { release(b, t, me); d.task = null; }
  };
  if (bay && bay.done && d.battery < 0.25) {
    const a = bestAccess(b, bay); if (a >= 0) return assignD(mk('charge', bay.y * N + bay.x, a, bay.id));
  }
  const g = b.grid;
  let best: Task | null = null, bs = 1e9;
  if (d.kind === 'miner') {
    for (let i = 0; i < N * N; i++) {
      if (g.mark[i] !== 1 || !DIGGABLE(g.kind[i]) || b.claims.has('d:' + i)) continue;
      const f = bestFace(b, i); if (f < 0) continue;
      if (D[f] < bs) { bs = D[f]; best = mk('dig', i, f, -1, 'd:' + i); }
    }
  } else {
    for (const [i, p] of b.piles) {
      if (b.claims.has('p:' + i) || D[i] < 0 || !hasRoom(b, p.mat)) continue;
      if (D[i] < bs) { bs = D[i]; best = mk('haul', i, i, -1, 'p:' + i); }
    }
  }
  if (best) return assignD(best);
  // nothing to do: park by the bay (and top up)
  if (bay && bay.done) {
    const a = bestAccess(b, bay);
    if (a >= 0) { if (d.battery < 0.95) return assignD(mk('charge', bay.y * N + bay.x, a, bay.id)); if (a !== here) return assignD(mk('idle', a, a)); }
  }
  d.task = null;
}
function dropDrone(b: Base, d: Drone) {
  release(b, d.task, downer(d));
  if (d.carry) dropCarry(b, d);
  d.task = null; d.path = [];
}
export function stepDrone(b: Base, d: Drone, dt: number) {
  const t = d.task;
  if (!t) { d.act = 'idle'; return; }
  const me = downer(d);
  const done = () => { release(b, t, me); d.task = null; d.think = 99; };
  if (d.path.length) {
    const sp = DRONE_WALK[d.kind] * (d.battery > 0 ? 1 : 0.3);
    if (!walk(b, d, dt, sp)) { dropDrone(b, d); d.think = 99; return; }
    d.battery = Math.max(0, d.battery - dt / 600);
    d.act = 'drive';
    if (d.path.length) return;
  }
  t.phase = 'work';
  switch (t.k) {
    case 'charge': {
      const q = b.bld(t.b); if (q) faceTile(d, q.y * N + q.x, q.w, q.h);
      d.act = 'charge';
      d.battery = Math.min(1, d.battery + (dt / 40) * (b.flow.eff > 0 ? 1 : 0.2));
      if (d.battery >= 1) done();
      return;
    }
    case 'dig': {
      if (!valid(b, t, null)) return done();
      faceTile(d, t.target); d.act = 'drill';
      d.battery = Math.max(0, d.battery - dt / 240);
      t.t += dt * DRONES.miner.speed * (d.battery > 0 ? 1 : 0.25);
      fx(b, t, dt, t.target, 'dig');
      if (t.t >= HARD[b.grid.kind[t.target]]) { b.finishDig(t.target); done(); }
      return;
    }
    case 'haul': {
      if (t.leg === 0) {
        const p = b.piles.get(t.target); if (!p) return done();
        d.act = 'load'; t.t += dt;
        if (t.t < 0.7) return;
        const take = Math.min(p.n, 60 - (d.carry?.n ?? 0));
        if (d.carry && d.carry.mat === p.mat) d.carry.n += take; else d.carry = { mat: p.mat, n: take };
        p.n -= take; if (p.n <= 0) b.piles.delete(t.target);
        b.grid.version++; fx(b, t, 0, t.target, 'haul');
        release(b, t, me); t.claim = '';
        // up to three heaps a trip: another heap of the same stuff within ten tiles first
        bfs(b, tileOf(d), 10);
        if (t.n < 3 && d.carry.n < 60) {
          for (const [i, q] of b.piles) if (q.mat === d.carry.mat && D[i] > 0 && !b.claims.has('p:' + i) && claim(b, 'p:' + i, me)) {
            Object.assign(t, { target: i, stand: i, claim: 'p:' + i, leg: 0, t: 0, phase: 'go', n: t.n + 1 });
            d.path = pathTo(i);
            return;
          }
        }
        bfs(b, tileOf(d));
        const s = storeSpot(b);
        if (!s) { dropCarry(b, d); return done(); }
        Object.assign(t, { leg: 1, stand: s.at, b: s.bld.id, t: 0, phase: 'go' });
        d.path = pathTo(s.at);
        return;
      }
      d.act = 'dump'; t.t += dt;
      if (t.t < 0.8) return;
      if (d.carry) { const left = b.store(d.carry); d.carry.n = left; if (left > 0) dropCarry(b, d); else d.carry = null; }
      fx(b, t, 0, tileOf(d), 'haul');
      d.battery = Math.max(0, d.battery - 0.01);
      return done();
    }
    case 'idle': d.act = 'idle'; return done();
  }
}
