// EXTANT stomach and bowel (DESIGN.md 4). Contents are pieces {kind, mass, digested}; each digests at its kind's rate
// scaled by the animal's adaptation to that food class (fibre slow, protein fast). Digested mass becomes nutrients the
// vitals turn into energy, fat, protein and hydration; what the gut cannot use goes to the bowel. Overfull or toxic
// contents come back up (vomit). Pure data.
export type FoodKind = 'meat' | 'fat' | 'organ' | 'bone' | 'leaf' | 'grass' | 'fruit' | 'carrion' | 'water';
export type FoodClass = 'meat' | 'plant' | 'carrion' | 'water';
export interface Piece { kind: FoodKind; mass: number; digested: number; tox: number }
export interface Food { val: number; prot: number; water: number; resid: number; rate: number; cls: FoodClass; tox: number; col: number }
/** per kg: energy value (1 = lean meat), protein, water, indigestible residue, digest fraction per second, toxin */
export const FOOD: Record<FoodKind, Food> = {
  meat: { val: 1, prot: 0.2, water: 0.6, resid: 0.08, rate: 1 / 40, cls: 'meat', tox: 0, col: 0x8a2a22 },
  fat: { val: 2.2, prot: 0.02, water: 0.1, resid: 0.04, rate: 1 / 70, cls: 'meat', tox: 0, col: 0xd8c09a },
  organ: { val: 1, prot: 0.18, water: 0.7, resid: 0.06, rate: 1 / 35, cls: 'meat', tox: 0, col: 0x6a1a22 },
  bone: { val: 0.25, prot: 0.1, water: 0.1, resid: 0.7, rate: 1 / 150, cls: 'meat', tox: 0, col: 0xe0d6c0 },
  leaf: { val: 0.4, prot: 0.03, water: 0.6, resid: 0.45, rate: 1 / 90, cls: 'plant', tox: 0, col: 0x4a6a2a },
  grass: { val: 0.3, prot: 0.02, water: 0.5, resid: 0.55, rate: 1 / 110, cls: 'plant', tox: 0, col: 0x7a8a3a },
  fruit: { val: 0.65, prot: 0.01, water: 0.8, resid: 0.2, rate: 1 / 45, cls: 'plant', tox: 0, col: 0xb05a2a },
  carrion: { val: 0.8, prot: 0.15, water: 0.5, resid: 0.12, rate: 1 / 45, cls: 'carrion', tox: 0.35, col: 0x5a3a2a },
  water: { val: 0, prot: 0, water: 1, resid: 0, rate: 1 / 6, cls: 'water', tox: 0, col: 0x6a8a9a },
};
export interface Adapt { meat: number; plant: number; carrion: number }
/** what one tick of digestion yielded (kg-equivalents; vitals scale by body mass) */
export interface Yield { val: number; prot: number; water: number; tox: number }

export class Stomach {
  pieces: Piece[] = [];
  /** bowel contents (kg) and what they came from (scat colour) */
  bowel = 0; bowelMeat = 0; bowelSeeds = 0;
  /** set when the contents must come up: 'overfull' | 'toxic' */
  urge: 'overfull' | 'toxic' | null = null;
  constructor(public cap: number, public bowelCap: number) {}
  /** undigested mass inside (kg) */
  get load() { let s = 0; for (const p of this.pieces) s += p.mass * (1 - p.digested); return s; }
  get fill() { return this.load / this.cap; }
  get bowelFill() { return this.bowel / this.bowelCap; }
  /** swallow a piece (merging with an undigested one of the same kind); toxicity 0..1 from rot */
  add(kind: FoodKind, mass: number, tox = 0) {
    const same = this.pieces.find((p) => p.kind === kind && p.digested < 0.05 && Math.abs(p.tox - tox) < 0.1);
    if (same) { same.tox = (same.tox * same.mass + tox * mass) / (same.mass + mass); same.mass += mass; }
    else this.pieces.push({ kind, mass, digested: 0, tox });
    if (this.fill > 1.05) this.urge = 'overfull';
  }
  /** digest for dt seconds; metab scales every rate (genome) */
  tick(dt: number, a: Adapt, metab = 1, out: Yield = { val: 0, prot: 0, water: 0, tox: 0 }): Yield {
    out.val = out.prot = out.water = out.tox = 0;
    for (const p of this.pieces) {
      const f = FOOD[p.kind], ad = f.cls === 'water' ? 1 : a[f.cls];
      const d = Math.min(1 - p.digested, f.rate * (0.25 + 0.75 * ad) * metab * dt);
      if (d <= 0) continue;
      p.digested += d;
      const kg = p.mass * d, absorb = f.cls === 'water' ? 1 : 0.35 + 0.65 * ad;
      out.val += kg * f.val * absorb; out.prot += kg * f.prot * absorb; out.water += kg * f.water;
      // rot and carrion poison a gut that is not made for them
      out.tox += kg * (f.tox + p.tox) * Math.pow(1 - a.carrion, 1.5);
      const res = kg * (f.resid + (1 - absorb) * (1 - f.resid) * 0.5);
      this.bowel += res;
      if (f.cls === 'meat' || f.cls === 'carrion') this.bowelMeat += res;
      if (p.kind === 'fruit') this.bowelSeeds += res * 0.5;
    }
    this.pieces = this.pieces.filter((p) => p.digested < 0.999);
    return out;
  }
  /** empty the stomach (vomit): what came up, as pieces */
  vomit(): Piece[] { const up = this.pieces.map((p) => ({ ...p, mass: p.mass * (1 - p.digested), digested: 0 })); this.pieces = []; this.urge = null; return up; }
  /** empty the bowel: the scat's mass (kg), share of meat in it and seeds */
  poop(): { mass: number; meat: number; seeds: number } | null {
    if (this.bowel < this.bowelCap * 0.08) return null;
    const r = { mass: this.bowel, meat: this.bowel > 0 ? this.bowelMeat / this.bowel : 0, seeds: this.bowelSeeds };
    this.bowel = this.bowelMeat = this.bowelSeeds = 0;
    return r;
  }
  /** what is inside, grouped by kind (the HUD's stomach panel) */
  summary(): { kind: FoodKind; mass: number; digested: number }[] {
    const m = new Map<FoodKind, { kind: FoodKind; mass: number; digested: number }>();
    for (const p of this.pieces) {
      const e = m.get(p.kind) ?? { kind: p.kind, mass: 0, digested: 0 };
      const left = p.mass * (1 - p.digested);
      e.digested = (e.digested * e.mass + p.digested * left) / Math.max(1e-6, e.mass + left); e.mass += left; m.set(p.kind, e);
    }
    return [...m.values()].sort((a, b) => b.mass - a.mass);
  }
}
/** stomach and bowel capacity (kg) for an animal of this mass and plant adaptation */
export const stomachCap = (mass: number, plant: number) => mass * (0.07 + 0.05 * plant);
export const bowelCap = (mass: number) => mass * 0.025;
