// Land and water works: structures that engineer the ecosystem around the base. A sluice gate in a dam line holds
// water back and floods the hollow behind it (or lets it run and irrigates downstream), sprinklers water the ground,
// the spreader fertilises it, the sprayer poisons it, the seed planter sows saved plant prefabs on a grid. Troughs only
// hold fodder (the beasts of the room eat from them: beasts/ranch.ts); the old capture pen and clone breeder are gone
// (V9: a Cage Trap catches, a Breeding Pen room breeds by crossover; the kinds stay inert for old saves).
// Each calls the ecosystem simulation (game.eco: irrigate, attract, repel, fertilise...) when it exists, and
// falls back to the region's own fertility and moisture fields when it does not.
import * as THREE from 'three';
import type { Factory, FBuilding } from './factory';
import type { Creature } from '../game/creature';
import { ITEMS, type ItemId } from './items';
import { gbuf } from '../gfx/gbuf';
import { RAMPS } from '../art/palette';
import { toast } from '../ui/kit';
import { sfx } from '../audio/audio';

/** the ecosystem agent's interface (all optional until it lands) */
export interface EcoAPI {
  irrigate?(x: number, z: number, r: number, amt?: number, ttl?: number): unknown;
  attract?(x: number, z: number, kind: string, strength: number, ttl: number): unknown;
  repel?(x: number, z: number, kind: string, strength: number, ttl: number): unknown;
  fertilise?(x: number, z: number, r: number, amt?: number): void;
  fertilize?(x: number, z: number, r: number, amt?: number): void;
  poison?(x: number, z: number, r: number, amt?: number): void;
  flood?(x: number, z: number, level: number, cells: number[]): void;
  fertility?(x: number, z: number): number;
  moisture?(x: number, z: number): number;
}
type Eco = EcoAPI | undefined;
interface EcoState { t?: number; captive?: Creature | null; flood?: number[]; level?: number; mesh?: THREE.Mesh | null; old?: Float32Array; grid?: number; prefab?: string }
const S = (b: FBuilding) => b as unknown as EcoState & FBuilding;
const take = (b: FBuilding, ids: ItemId[], n = 1): ItemId | null => { for (const id of ids) { const h = b.inBuf.get(id) ?? 0; if (h >= n) { b.inBuf.set(id, h - n); return id; } } return null; };
const has = (b: FBuilding, ids: ItemId[]) => ids.some((id) => (b.inBuf.get(id) ?? 0) >= 1);
/** what a trough holds: the Feed Mixer's fodder (the old feed until the catalogue has it) */
const FODDER = (ITEMS['fodder' as ItemId] ? 'fodder' : 'feed') as ItemId;

export function ecoOf(f: Factory): Eco { return (f.g as unknown as { eco?: EcoAPI }).eco ?? (f.g.world as unknown as { eco?: EcoAPI }).eco; }
/** which items an eco structure takes */
export function ecoWants(b: FBuilding, id: ItemId): boolean {
  switch (b.kind) {
    case 'sprinkler': return id === 'water';
    case 'spreader': return id === 'dung' || id === 'carbon';
    case 'sprayer': return id === 'herbicide';
    case 'trough': return id === FODDER;
    case 'pen': case 'breeder': return false;
    default: return false;
  }
}
/** the fallback fields: nudge fertility / moisture over a disc of the region */
function field(f: Factory, arr: Float32Array, x: number, z: number, r: number, amt: number) {
  const N = f.N;
  for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz++) for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
    const X = Math.floor(x) + dx, Z = Math.floor(z) + dz; if (X < 0 || Z < 0 || X >= N || Z >= N) continue;
    const d = Math.hypot(dx, dz) / r; if (d > 1) continue;
    const k = Z * N + X; arr[k] = Math.max(0, Math.min(1, arr[k] + amt * (1 - d * 0.6)));
  }
}

export function ecoStep(f: Factory, b: FBuilding, dt: number) {
  const s = S(b), g = f.g, eco = ecoOf(f), R = g.region, fx = g.fx;
  s.t = (s.t ?? 0) + dt;
  const rad = b.def.radius ?? 5;
  if (b.def.power > 0 && b.sat <= 0.01 && b.kind !== 'sluice') { b.status = 'nopower'; return; }
  if (!b.on && b.kind !== 'sluice') { b.status = 'offline'; return; }
  switch (b.kind) {
    case 'sluice': return sluice(f, b);
    case 'sprinkler': {
      if (!has(b, ['water'])) { b.status = 'starved'; return; }
      b.status = 'working'; b.running = true;
      if (s.t < 2) { if (Math.random() < dt * 14) spray(f, b, 0x9cb2a5, rad, 1.6); return; }
      s.t = 0; take(b, ['water']);
      if (eco?.irrigate) eco.irrigate(b.x, b.z, rad, 1, 3); else { field(f, R.wet, b.x, b.z, rad, 0.05); field(f, R.damp, b.x, b.z, rad, 0.04); field(f, R.fert, b.x, b.z, rad, 0.01); }
      return;
    }
    case 'spreader': {
      if (!has(b, ['dung', 'carbon'])) { b.status = 'starved'; return; }
      b.status = 'working'; b.running = true;
      if (Math.random() < dt * 10) spray(f, b, RAMPS.soil[3], rad, 0.6);
      if (s.t < 4) return;
      s.t = 0; const used = take(b, ['dung', 'carbon']);
      const amt = used === 'dung' ? 0.3 : 0.15;
      const fz = eco?.fertilise ?? eco?.fertilize;
      if (fz) fz.call(eco, b.x, b.z, rad, amt); else field(f, R.fert, b.x, b.z, rad, amt * 0.2);
      return;
    }
    case 'sprayer': {
      if (!has(b, ['herbicide'])) { b.status = 'starved'; return; }
      b.status = 'working'; b.running = true;
      if (Math.random() < dt * 12) spray(f, b, RAMPS.ichor[4], rad, 0.9);
      if (s.t < 3) return;
      s.t = 0; take(b, ['herbicide']);
      const fl = g.world.flora;
      fl.near(b.x, b.z, rad, (i) => { if (fl.bio[i] > 0.05) fl.eat(i, 0.18); });
      g.world.near(b.x, b.z, rad, (c) => { if (c.dead || c.faction === 'veyr') return; c.poison = Math.max(c.poison, 4); if (c.faction === 'wild' && c.mind !== 'attack') { c.mind = 'flee'; c.fleeT = 2; c.target = 0; } });
      eco?.poison?.(b.x, b.z, rad, 0.5); eco?.repel?.(b.x, b.z, 'all', 1, 4);
      if (!eco?.poison) field(f, R.fert, b.x, b.z, rad, -0.04);
      return;
    }
    case 'planter': return planter(f, b);
    case 'trough': { const n = b.inBuf.get(FODDER) ?? 0; b.status = n >= 1 ? 'idle' : 'starved'; b.running = false; b.note = n >= 1 ? `${Math.floor(n)} FODDER` : 'NEEDS FODDER'; return; }
    case 'pen': case 'breeder': b.status = 'offline'; b.note = 'RETIRED: BUILD A CAGE TRAP / A BREEDING PEN ROOM'; return;
    default: b.status = 'idle';
  }
}
function spray(f: Factory, b: FBuilding, col: number, r: number, up: number) {
  const a = Math.random() * Math.PI * 2, d = Math.random() * r;
  f.g.fx.burst(b.x + Math.cos(a) * d * 0.3, b.y + 1.2, b.z + Math.sin(a) * d * 0.3, 1, col, { speed: r * 0.6, up, size: 2.2, life: 0.9, grav: 3 });
}
/** grazers wander in to the bait */
function lure(f: Factory, b: FBuilding, r: number) {
  const eco = ecoOf(f);
  if (eco?.attract) { eco.attract(b.x, b.z, 'grazer', 1, 4); return; }
  f.g.world.near(b.x, b.z, r, (c) => {
    if (c.dead || c.faction !== 'wild' || c.diet === 'carn' || c.mind === 'flee' || c.mind === 'attack') return;
    if (Math.random() < 0.3) { c.mind = 'wander'; c.goalX = b.x + (Math.random() - 0.5) * 1.5; c.goalZ = b.z + (Math.random() - 0.5) * 1.5; c.path = null; }
  });
}

// ------------------------------------------------------------------ dam and sluice
function sluice(f: Factory, b: FBuilding) {
  const s = S(b);
  // closed (b.on false) holds the water back; open lets it run and irrigates downstream
  b.status = b.on ? 'working' : 'idle';
  if (!b.on && !s.flood) floodBehind(f, b);
  if (b.on && s.flood) drain(f, b);
  if (b.on && (s.t ?? 0) > 3) {
    s.t = 0;
    const [fx, fz] = b.fwd, x = b.x + fx * 4, z = b.z + fz * 4, eco = ecoOf(f);
    if (eco?.irrigate) eco.irrigate(x, z, b.def.radius ?? 9, 0.6, 4); else { field(f, f.g.region.wet, x, z, 7, 0.03); field(f, f.g.region.fert, x, z, 7, 0.01); }
  }
}
/** fill the hollow behind a closed sluice up to the crest of its dam (bounded), and draw the new water */
function floodBehind(f: Factory, b: FBuilding) {
  const R = f.g.region, N = f.N, s = S(b);
  const level = b.y + 1.35, [fx, fz] = b.fwd;
  const sx = b.cx - fx, sz = b.cz - fz;
  const seen = new Uint8Array(N * N), out: number[] = [], q: number[] = [];
  const ok = (X: number, Z: number) => {
    if (X < 1 || Z < 1 || X >= N - 1 || Z >= N - 1) return false;
    if (Math.hypot(X - b.cx, Z - b.cz) > 14) return false;
    const k = Z * N + X, o = f.at(X, Z);
    if (o && (o.kind === 'dam' || o.kind === 'sluice' || o.kind === 'wall')) return false;
    return R.h[k] < level - 0.08;
  };
  if (!ok(sx, sz)) { s.flood = []; return; }
  q.push(sz * N + sx); seen[sz * N + sx] = 1;
  while (q.length && out.length < 420) {
    const k = q.shift()!; out.push(k);
    const X = k % N, Z = Math.floor(k / N);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = X + dx, nz = Z + dz, nk = nz * N + nx; if (!seen[nk] && ok(nx, nz)) { seen[nk] = 1; q.push(nk); } }
  }
  s.flood = out; s.level = level;
  const eco = ecoOf(f);
  if (eco?.flood) { eco.flood(b.x, b.z, level, out); return; }
  // the water rises in the hollow: the region counts it as river water (pumps can draw it), and a sheet of water is
  // drawn over it
  s.old = new Float32Array(out.length);
  out.forEach((k, i) => { s.old![i] = R.riverY[k]; R.riverY[k] = Math.max(R.riverY[k], level); });
  const pos: number[] = [];
  for (const k of out) { const X = k % N, Z = Math.floor(k / N), y = level - 0.12; pos.push(X, y, Z, X, y, Z + 1, X + 1, y, Z + 1, X, y, Z, X + 1, y, Z + 1, X + 1, y, Z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const m = gbuf(new THREE.MeshLambertMaterial({ color: RAMPS.water[3], transparent: true, opacity: 0.72, emissive: new THREE.Color(RAMPS.water[1]), depthWrite: false }), 0);
  s.mesh = new THREE.Mesh(g, m); s.mesh.renderOrder = 2;
  f.render.group.add(s.mesh);
  if (out.length > 20) { toast(`The sluice closes: <b>${out.length} m&sup2;</b> of hollow floods behind the dam`, 'good', 2600); sfx('squelch', 0.5, 0.6); }
}
function drain(f: Factory, b: FBuilding) {
  const R = f.g.region, s = S(b);
  if (s.old && s.flood) s.flood.forEach((k, i) => { R.riverY[k] = s.old![i]; });
  if (s.mesh) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose(); s.mesh = null; }
  s.flood = undefined; s.old = undefined;
}
/** a sluice is taken down: its reservoir drains */
export function ecoRemoved(f: Factory, b: FBuilding) {
  if (b.kind === 'sluice') drain(f, b);
  const s = S(b);
  if (s.captive && !s.captive.dead) { s.captive.order = null; s.captive = null; }
}

// ------------------------------------------------------------------ seed planter
function planter(f: Factory, b: FBuilding) {
  const s = S(b), h = f.hive, run = f.g.run;
  const pf = run.plants.find((p) => p.name === s.prefab) ?? run.plants[run.plants.length - 1];
  if (!pf) { b.status = 'idle'; b.note = 'NO PLANT PREFAB SAVED'; return; }
  s.prefab = pf.name;
  if ((s.t ?? 0) < 4 / Math.max(0.2, b.sat)) { if (b.status !== 'starved') b.status = 'working'; return; }
  s.t = 0;
  const r = b.def.radius ?? 7;
  // walk the 2 m grid outward from the planter: the first free point gets a seed
  const pts: [number, number][] = [];
  for (let dz = -r; dz <= r; dz += 2) for (let dx = -r; dx <= r; dx += 2) { const d = Math.hypot(dx, dz); if (d <= r && d > 1.9) pts.push([b.x + dx, b.z + dz]); }
  pts.sort((a, c) => Math.hypot(a[0] - b.x, a[1] - b.z) - Math.hypot(c[0] - b.x, c[1] - b.z));
  s.grid = s.grid ?? 0;
  let why = 'FIELD FULL';
  for (let k = 0; k < pts.length; k++) {
    const [x, z] = pts[(s.grid + k) % pts.length];
    if (f.at(Math.floor(x), Math.floor(z))) continue;
    const w = h.whySow(pf, x, z);
    if (!w) { h.sow(pf, x, z); s.grid = (s.grid + k + 1) % pts.length; b.status = 'working'; b.note = ''; b.running = true; return; }
    if (w.startsWith('Needs')) { why = w.toUpperCase(); break; }
  }
  b.status = 'starved'; b.note = why; b.running = false;
}

