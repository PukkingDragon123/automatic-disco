// The colony's ground: the crashed drop pod (the core) and the ground it holds. V9 (src/game/V9.md 2.6) cut the
// Veyr economy: no abstract currency, no printed or brooded creatures, no grown structures, no rival asteroid, no
// corpse digestion and no loose pickups. What is left:
//   - the core (the pod) and the held ground around it and around grafted plants (territory, the vision mask);
//   - grafting a plant (paid with a real ore item) and sowing a known species from its own seed (a real item);
//   - the colony's allies (beasts taken in by the ranch or the works) and their cap;
//   - core cells (skill points) awarded for milestones;
//   - gather(): a raw material really taken from the world (an arm, a drone, a foraging beast) goes into the hold as
//     the real item it is (src/inv/storage.ts gather/itemAt).
import * as THREE from 'three';
import type { World } from './world';
import { Building, BDEFS } from './buildings';
import type { Creature } from './creature';
import type { Faction } from './species';
import type { Fx } from './fx';
import type { Game } from './game';
import { SKILL } from './skills';
import { VEYR } from '../world/palette';
import { clamp } from '../core/rand';
import { toast } from '../ui/kit';
import { sfx } from '../audio/audio';
import type { ItemId, MatClass } from '../factory/items';
import { seedOfArch } from '../inv/storage';

/** what is left of the hive's own stock: helix, the gene-forge's currency (earned from genomes, spent on designs) */
export interface HiveRes { helix: number }
/** a bill in real items (a material class, e.g. 'ore', is paid by any item of that class) */
export type Cost = Partial<Record<ItemId, number>>;
type Res = MatClass;
const RES: Res[] = ['ore', 'carbon', 'water', 'soil'];

export const EM_LEVELS = [0, 0.04, 0.1, 0.2, 0.32];
/** the land fraction that wins the region */
export const WIN_TERRITORY = 0.45;
export const GRAFT_COST: Cost = { ore: 2 };

const TERR_STEPS: [number, number][] = [[0.05, 1], [0.1, 1], [0.2, 1], [0.3, 2], [0.4, 2]];

/** the old field powers: data only (the legacy HUD's icons and combat.ts read it); Game no longer casts them */
export type Ability = 'snare' | 'pulse' | 'pull' | 'lance' | 'bloom' | 'storm' | 'shape' | 'repel' | 'lode';
export const ABILITIES: Record<Ability, { name: string; key: string; charge: number; bio: number; em: number; cd: number; desc: string; range: number }> = {
  snare: { name: 'Tendril Snare', key: '1', charge: 10, bio: 0, em: 99, cd: 2, range: 3.5, desc: 'Retired.' },
  pulse: { name: 'Gravity Slam', key: '2', charge: 25, bio: 0, em: 99, cd: 8, range: 0, desc: 'Retired.' },
  pull: { name: 'Telekinesis', key: '3', charge: 15, bio: 0, em: 99, cd: 5, range: 0, desc: 'Retired.' },
  bloom: { name: 'Overgrowth', key: '4', charge: 0, bio: 0, em: 99, cd: 12, range: 0, desc: 'Retired.' },
  lance: { name: 'Mind Lance', key: '5', charge: 35, bio: 0, em: 99, cd: 6, range: 0, desc: 'Retired.' },
  shape: { name: 'Earthshape', key: '7', charge: 8, bio: 0, em: 99, cd: 0.5, range: 0, desc: 'Retired.' },
  repel: { name: 'Repulse', key: '8', charge: 20, bio: 0, em: 99, cd: 6, range: 0, desc: 'Retired.' },
  lode: { name: 'Gravity Well', key: '9', charge: 15, bio: 0, em: 99, cd: 12, range: 0, desc: 'Retired.' },
  storm: { name: 'Gravity Storm', key: '6', charge: 90, bio: 0, em: 99, cd: 40, range: 0, desc: 'Retired.' },
};

export interface Graft { i: number; x: number; z: number; r: number; t: number; k: number; grow: number; sown: boolean }

const ease = (t: number) => { const c = 1.7; t -= 1; return 1 + t * t * ((c + 1) * t + c); };
const _v = new THREE.Vector3();

export class Hive {
  res: HiveRes = { helix: 0 };
  core: Building | null = null;
  buildings: Building[] = [];
  /** held ground 0..1 per cell (the terrain's moss channel draws it) */
  readonly cov: Float32Array;
  /** what the hive claims (the core, grafts), before contest */
  readonly claim: Float32Array;
  /** ground its creatures have walked */
  readonly trail: Float32Array;
  emLevel = 1; cells = 0;
  grafts = new Map<number, Graft>();
  private graftList: Graft[] = [];
  /** the colony's beasts (taken in by the ranch or the works) */
  allies = new Set<Creature>();
  /** rallied to the pod (the troops screen) */
  follow = false;
  private tick = 0; private claimT = 0; private claimDirty = true;
  private land: Uint8Array; private landN = 1; private lastFrac = -1;
  supplyUsed = 0; supplyCap = 6;
  /** genes a genome harvest may take (the forge's harvest screen) */
  absorbCap = 1;
  readonly color: number; readonly vein: number;
  /** graft tint channel for the flora shader */
  readonly gfac = 0;
  lost = false;
  onEvent?: (e: string, d: unknown) => void;
  game: Game | null = null;
  readonly winAt = WIN_TERRITORY;
  private terrDone = new Set<number>();
  /** fractional gathers per material class, until a whole item is taken */
  private frac: Record<Res, number> = { ore: 0, carbon: 0, water: 0, soil: 0 };

  constructor(readonly w: World, readonly faction: Faction, readonly fx: Fx) {
    const R = w.region, N = R.N;
    this.cov = w.moss;
    this.claim = new Float32Array(N * N); this.trail = new Float32Array(N * N);
    this.land = new Uint8Array(N * N);
    let n = 0;
    for (let i = 0; i < N * N; i++) if (R.h[i] >= R.water && !R.solid[i]) { this.land[i] = 1; n++; }
    this.landN = Math.max(1, n);
    this.color = VEYR.vein; this.vein = VEYR.vein;
  }
  get isVeyr() { return this.faction === 'veyr'; }
  private get run() { return this.game?.run ?? null; }
  private has(id: string) { return !!this.game?.run.skills.has(id); }
  private get storage() { return (this.game as unknown as { storage?: { lack(c: Cost): string | null; pay(c: Cost): boolean; gather(item: ItemId, n: number, x: number, y: number, z: number): number; itemAt(res: Res, x?: number, z?: number): ItemId; hold: { room(id: ItemId): number } } } | null)?.storage ?? null; }

  /** wire the hive to the region screen */
  attach(g: Game) {
    this.game = g;
    g.on('prefab', (d: { kind?: string; name?: string }) => { if (d?.kind === 'creature' && d.name) this.once('m.cp.' + d.name, 1, `${d.name} saved as a prefab`); });
  }
  /** where the colony acts from: the pod (the player stand-in, player.ts), if it is down */
  golem(out = _v): THREE.Vector3 | null {
    const p = this.game?.player as unknown as { x: number; y: number; z: number; started?: boolean } | undefined;
    if (p && p.started !== false && Number.isFinite(p.x)) return out.set(p.x, p.y, p.z);
    return this.core ? out.set(this.core.x, this.core.y, this.core.z) : null;
  }

  plantCore(x: number, z: number) {
    const b = new Building(BDEFS.core, this.faction, x, z, this.w.region.heightAt(x, z) - 0.6);
    b.done = true; b.progress = 1; b.hp = b.maxHp; b.U.uGrow.value = 1;
    this.core = b; this.buildings.push(b); this.w.scene.add(b.mesh);
    // the crash site is home ground from the first moment
    const N = this.w.region.N;
    this.rebuildClaim();
    for (let i = 0; i < N * N; i++) if (this.land[i] && this.claim[i] >= 0.5) this.cov[i] = Math.max(this.cov[i], this.claim[i]);
  }

  // ================================================================== real items
  /** is the hold full for a material class */
  full(r: Res) { const st = this.storage; return !!st && st.hold.room(st.itemAt(r)) <= 0; }
  /** what is missing to pay a bill of real items (null if it can be paid) */
  lack(c: Cost): string | null { const st = this.storage; return st ? st.lack(c) : 'No stores'; }
  pay(c: Cost): boolean { const st = this.storage; return !!st && st.pay(c); }
  /** a raw material really taken from the world at (x, y, z) (an arm, a drone, a foraging beast): a material class
   *  becomes the item it is there (whole items only; fractions wait for the rest), an item id goes in as itself.
   *  Returns how many items went into the hold */
  gather(res: Res | ItemId, amt: number, x: number, y: number, z: number, _quiet = false): number {
    const st = this.storage; if (!st || !(amt > 0)) return 0;
    if (RES.includes(res as Res)) {
      const r = res as Res;
      this.frac[r] += amt;
      const n = Math.floor(this.frac[r] + 1e-6); if (n <= 0) return 0;
      this.frac[r] -= n;
      return st.gather(st.itemAt(r, x, z), n, x, y, z);
    }
    return st.gather(res as ItemId, Math.floor(amt), x, y, z);
  }
  /** core cells: granted to the skill tree, announced */
  award(n: number, why: string) {
    const g = this.game; if (!g || n <= 0) return;
    g.run.skills.grant(n, why);
    g.emit('points', { n, why });
    toast(`+${n} CORE CELL${n > 1 ? 'S' : ''} &middot; ${why}`, 'good', 3600);
    sfx('done', 1, 0.6);
  }
  private once(key: string, n: number, why: string) {
    const f = this.run?.flags; if (!f || f[key]) return;
    f[key] = 1; this.award(n, why);
  }

  // ================================================================== territory
  /** territory held, 0..1 of the region's land */
  territory(): number { return this.cells / this.landN; }
  covAt(x: number, z: number) { const N = this.w.region.N; return this.cov[clamp(Math.floor(z), 0, N - 1) * N + clamp(Math.floor(x), 0, N - 1)]; }
  /** is this ground the colony's own */
  holds(x: number, z: number) { return this.covAt(x, z) >= 0.5; }
  inField(x: number, z: number) {
    if (this.holds(x, z)) return true;
    const g = this.golem(); return !!g && (g.x - x) ** 2 + (g.z - z) ** 2 < 14 * 14;
  }

  private graftR(i: number) { const sp = this.w.flora.species[this.w.flora.sp[i]]; return sp.tree ? 4.6 : sp.hmax > 1.2 ? 3.8 : 3.1; }
  private effR(g: Graft) { return g.r * clamp(0.35 + g.t / 9, 0.35, 1) * (g.sown ? clamp(g.grow, 0, 1) : 1) + (g.t > 50 ? 0.9 : 0); }
  private rebuildClaim() {
    const R = this.w.region, N = R.N, cl = this.claim;
    cl.fill(0);
    const stamp = (x: number, z: number, r: number, tail: number) => {
      const e = r + tail, x0 = Math.max(0, Math.floor(x - e)), x1 = Math.min(N - 1, Math.ceil(x + e)), z0 = Math.max(0, Math.floor(z - e)), z1 = Math.min(N - 1, Math.ceil(z + e));
      for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++) {
        const d = Math.sqrt((X + 0.5 - x) ** 2 + (Z + 0.5 - z) ** 2);
        if (d >= e) continue;
        cl[Z * N + X] += d < r ? 1 - 0.5 * (d / r) * (d / r) : 0.5 * (1 - (d - r) / tail);
      }
    };
    if (this.core && !this.lost) stamp(this.core.x, this.core.z, 5, 2.4);
    for (const g of this.graftList) stamp(g.x, g.z, this.effR(g), 2.4);
    for (let i = 0; i < N * N; i++) if (cl[i] > 1) cl[i] = 1;
    this.claimDirty = false;
  }
  private paintTrail(x: number, z: number, k: number) {
    const N = this.w.region.N, r = 1.7, tr = this.trail, x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(N - 1, Math.floor(x + r)), z0 = Math.max(0, Math.floor(z - r)), z1 = Math.min(N - 1, Math.floor(z + r));
    for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++) {
      const i = Z * N + X; if (!this.land[i]) continue;
      const d = Math.sqrt((X + 0.5 - x) ** 2 + (Z + 0.5 - z) ** 2); if (d >= r) continue;
      tr[i] = Math.min(1, tr[i] + k * (1 - d / r));
    }
  }
  /** grafts and trails -> held ground; territory events and milestones */
  private territoryTick(dt: number) {
    const N = this.w.region.N, cov = this.cov, cl = this.claim, tr = this.trail, land = this.land;
    if (this.claimDirty) this.rebuildClaim();
    if (!this.lost) for (const c of this.w.creatures) if (!c.dead && c.faction === this.faction && !c.canFly) this.paintTrail(c.x, c.z, dt * 0.32);
    let cells = 0;
    for (let i = 0; i < N * N; i++) {
      if (tr[i] > 0) tr[i] = Math.max(0, tr[i] - dt * 0.003);
      if (!land[i]) { cov[i] = 0; continue; }
      const tgt = this.lost ? 0 : Math.max(cl[i], tr[i]), c = cov[i];
      cov[i] = tgt > c ? Math.min(tgt, c + dt * 0.8) : Math.max(tgt, c - dt * 0.3);
      if (cov[i] >= 0.5) cells++;
    }
    this.cells = cells;
    this.flushCov();
    const f = this.territory();
    let lvl = 1; for (let k = 1; k < EM_LEVELS.length; k++) if (f >= EM_LEVELS[k]) lvl = k + 1;
    if (lvl !== this.emLevel) { const up = lvl > this.emLevel; this.emLevel = lvl; if (up) this.onEvent?.('em', lvl); }
    if (Math.abs(f - this.lastFrac) >= 0.005 || (f === 0) !== (this.lastFrac === 0)) { this.lastFrac = f; this.game?.emit('territory', { frac: f }); }
    for (const [at, n] of TERR_STEPS) if (f >= at && !this.terrDone.has(at)) { this.terrDone.add(at); this.award(n, `${Math.round(at * 100)}% of the land held`); }
  }
  flushCov() {
    const t = this.w.terrain, N = this.w.region.N;
    for (let i = 0; i < N * N; i++) t.setMoss(i, this.cov[i]);
    t.mossFlush();
  }

  // ------------------------------------------------------------------ grafting
  /** which hive (if any) has modified flora instance i */
  ownerOf(i: number): Hive | null { for (const h of this.w.hives) if (h.grafts.has(i)) return h; return this.grafts.has(i) ? this : null; }
  isGrafted(i: number) { return this.grafts.has(i); }
  /** why flora instance i cannot be grafted right now (null if it can) */
  whyGraft(i: number): string | null {
    const fl = this.w.flora;
    if (!(i >= 0 && i < fl.n)) return 'Nothing to graft';
    if (this.grafts.has(i)) return 'Already grafted';
    if (fl.bio[i] <= 0.08) return 'Too far gone to graft';
    if (!this.has('graft')) return `Needs ${SKILL.graft?.name ?? 'Grafting'}`;
    return this.lack(GRAFT_COST);
  }
  /** modify flora instance i into the colony's growth (paid with ore): it claims the ground around it */
  graftPlant(i: number): boolean {
    if (this.whyGraft(i)) return false;
    if (!this.pay(GRAFT_COST)) return false;
    this.applyGraft(i, false, false);
    return true;
  }
  private applyGraft(i: number, sown: boolean, quiet: boolean) {
    const w = this.w, fl = w.flora;
    for (const h of w.hives) if (h !== this && h.grafts.has(i)) h.ungraft(i);
    const g: Graft = { i, x: fl.x[i], z: fl.z[i], r: this.graftR(i), t: 0, k: 0, grow: sown ? 0 : 1, sown };
    this.grafts.set(i, g); this.graftList.push(g);
    this.claimDirty = true;
    fl.setGraft(i, 0.001, this.gfac);
    const sp = fl.species[fl.sp[i]], y = w.surfaceY(g.x, g.z), hgt = Math.min(3, sp.hmax);
    if (!quiet) {
      this.fx.burst(g.x, y + hgt * 0.4, g.z, 16, this.vein, { glow: true, speed: 1.4, up: 2, size: 2.6, life: 0.9, grav: 1 });
      this.fx.burst(g.x, y + hgt * 0.5, g.z, 8, 0x9aa6ae, { speed: 1.6, up: 2.2, size: 2.4, life: 0.7, grav: 7 });
      sfx('crack', 0.8, 0.5); sfx('grow', 1, 0.6);
    }
    this.game?.emit('graft', { x: g.x, z: g.z, kind: sp.name });
    this.once('m.graft', 1, 'first plant grafted');
  }
  /** release a graft (the plant was cut, built over or died) */
  ungraft(i: number) {
    const g = this.grafts.get(i); if (!g) return;
    this.grafts.delete(i);
    const k = this.graftList.indexOf(g); if (k >= 0) this.graftList.splice(k, 1);
    this.w.flora.setGraft(i, 0, 0);
    this.claimDirty = true;
  }

  // ------------------------------------------------------------------ sowing a known species from its own seed
  /** what sowing costs: the species' own seed (a real item from that plant, src/inv/storage.ts seedOfArch) */
  sowCost(p: { name: string; kind: number }): Cost {
    const sp = this.w.flora.species[this.resolveKind(p)];
    return { [seedOfArch(sp?.arch ?? '')]: sp?.tree ? 2 : 1 };
  }
  private resolveKind(p: { name: string; kind: number }) {
    const S = this.w.flora.species;
    const k = S.findIndex((s) => s.name === p.name);
    return k >= 0 ? k : ((p.kind % S.length) + S.length) % S.length;
  }
  whySow(p: { name: string; kind: number; seed: number }, x: number, z: number): string | null {
    const w = this.w, R = w.region, fl = w.flora;
    if (!this.has('sow')) return `Needs ${SKILL.sow?.name ?? 'Sowing'}`;
    if (x < 2 || z < 2 || x > R.N - 2 || z > R.N - 2) return 'Out of bounds';
    if (R.isSolid(x, z)) return 'Rock in the way';
    const sp = fl.species[this.resolveKind(p)];
    if (!sp) return 'Unknown seed';
    if (R.isWater(x, z) !== sp.water) return sp.water ? 'It grows in water' : 'It needs dry ground';
    let crowded = false;
    fl.near(x, z, sp.tree ? 1.6 : 0.55, (i) => { if (fl.bio[i] > 0.05) crowded = true; });
    if (crowded) return 'Too crowded';
    return this.lack(this.sowCost(p));
  }
  /** plant a known species from its seed at x,z (it grows in, grafted) */
  sow(prefab: { name: string; kind: number; seed: number }, x: number, z: number): boolean {
    if (this.whySow(prefab, x, z)) return false;
    const fl = this.w.flora;
    if (!this.pay(this.sowCost(prefab))) return false;
    const i = fl.addPlant(this.resolveKind(prefab), prefab.seed, x, z);
    if (i < 0) { toast('The ground here will take no more', 'warn', 1600); return false; }
    fl.setGrow(i, 0);
    this.applyGraft(i, true, true);
    const y = this.w.surfaceY(x, z);
    this.fx.burst(x, y + 0.1, z, 18, 0x8a6a4a, { speed: 1.4, up: 2.4, size: 3, life: 0.7, grav: 7 });
    sfx('grow', 1.2, 0.8);
    this.once('m.sow', 1, 'first seed sown');
    return true;
  }

  // ------------------------------------------------------------------ the colony's beasts
  /** how many beasts the colony can keep (the works' pens add to it: factory/ui, biotech habitats) */
  allyCap() { return 4 + (this.has('convert') ? 2 : 0) + (this.has('vat') ? 3 : 0) + (this.game?.factory?.barracks ?? 0) * 4; }
  /** take a creature born, caught or bred on the colony's side into the fold */
  adopt(c: Creature) { c.faction = this.faction; c.homeX = c.x; c.homeZ = c.z; this.allies.add(c); c.fx.moss.value = 0.24; }
  allyCount() { let n = 0; for (const c of this.allies) if (!c.dead) n++; return n; }
  countUnits() { let n = 0; for (const c of this.w.creatures) if (!c.dead && c.faction === this.faction) n++; this.supplyUsed = n; return n; }

  // ================================================================== main update
  update(dt: number) {
    this.animateFlora(dt);
    this.tick += dt;
    if (this.tick >= 0.25) { this.territoryTick(this.tick); this.tick = 0; }
    for (const b of this.buildings) b.sync(dt, this.w.time);
    for (const c of this.allies) if (c.dead || c.faction !== this.faction) this.allies.delete(c);
    this.supplyCap = this.allyCap();
  }
  /** grafts sheathe in, sown plants grow */
  private animateFlora(dt: number) {
    const fl = this.w.flora;
    let young = false;
    for (const g of this.graftList) {
      g.t += dt;
      if (g.t < 52) young = true;
      if (g.k < 1) { g.k = Math.min(1, g.k + dt / 1.6); fl.setGraft(g.i, g.k, this.gfac); }
      if (g.grow < 1) { g.grow = Math.min(1, g.grow + dt / 3.2); fl.setGrow(g.i, ease(g.grow)); }
    }
    this.claimT -= dt;
    if (young && this.claimT <= 0) { this.claimT = 1; this.claimDirty = true; }
  }

  allBuildings(): Building[] { return this.w.hives.flatMap((h) => h.buildings); }
  destroy(b: Building) {
    b.dead = true;
    this.fx.burst(b.x, b.y + 1, b.z, 30, 0x6a4a3a, { up: 4, speed: 3, size: 5, life: 1.2 });
    const i = this.buildings.indexOf(b); if (i >= 0) this.buildings.splice(i, 1);
    b.dispose();
    this.claimDirty = true;
    if (b === this.core) {
      this.lost = true; this.core = null;
      for (const g of [...this.graftList]) this.ungraft(g.i);
    }
  }
  /** @deprecated the moss is gone: nothing can be snared from it */
  snareable(_c: Creature) { return false; }
  /** nearest held ground to a point */
  nearestGrowth(x: number, z: number, maxR = 6): [number, number] | null {
    const N = this.w.region.N;
    let best: [number, number] | null = null, bd = 1e9;
    for (let dz = -maxR; dz <= maxR; dz++) for (let dx = -maxR; dx <= maxR; dx++) {
      const X = Math.floor(x) + dx, Z = Math.floor(z) + dz;
      if (X < 0 || Z < 0 || X >= N || Z >= N || this.cov[Z * N + X] < 0.6) continue;
      const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = [X + 0.5, Z + 0.5]; }
    }
    return best;
  }
}
