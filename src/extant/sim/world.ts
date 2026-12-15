// EXTANT world clock and relationships (DESIGN.md 10). Day and night (6 real minutes a day), WET and DRY seasons
// (10 real minutes each): the dry season drops the water, browns the grass, heats the day and sends the herds down the
// river. Relationships: per individual (trust, fear, rivalry, remembered) and per species pair (tolerance, fear,
// alliance, symbiosis). Pure data.
import { clamp01, clamp } from '../../core/rand';
import { SPECIES } from './species';

export const DAY = 360, SEASON = 600;
export class Clock {
  /** world seconds since the run began (starts at mid-morning of a wet season) */
  t = DAY * 0.32;
  get dayT() { return (this.t % DAY) / DAY; }
  /** 0 night .. 1 full day */
  get daylight() { return clamp01(Math.sin((this.dayT - 0.25) * Math.PI * 2) * 1.5 + 0.35); }
  get night() { return this.daylight < 0.3; }
  get seasonN() { return Math.floor(this.t / SEASON); }
  get season(): 'wet' | 'dry' { return this.seasonN % 2 === 0 ? 'wet' : 'dry'; }
  get seasonT() { return (this.t % SEASON) / SEASON; }
  /** 0 (deep wet) .. 1 (deep dry), smooth across the year */
  get dryK() { const y = (this.t / (SEASON * 2)) % 1; return clamp01(0.5 - 0.5 * Math.cos((y - 0.15) * Math.PI * 2)); }
  /** air temperature (°C) in the open */
  get airT() { return 19 + this.dryK * 8 + (this.daylight - 0.5) * 12; }
  /** how far the water has fallen (m) */
  get waterDrop() { return this.dryK * 0.9; }
  /** grass and leaf regrowth multiplier */
  get grow() { return 1.1 - this.dryK * 0.95; }
  get thirst() { return 1 + this.dryK * 0.7 + Math.max(0, this.airT - 28) * 0.05; }
  clock(): string { const h = Math.floor(this.dayT * 24), m = Math.floor((this.dayT * 24 - h) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
}

// ------------------------------------------------------------------------------------------------ relationships
export interface Rel { trust: number; fear: number; rivalry: number; seen: number }
export interface SpRel { tol: number; fear: number; ally: number; sym: number }
export type RelEvent = 'attacked' | 'fed' | 'groomed' | 'helped' | 'threatened' | 'mated' | 'courted' | 'fled';
const DELTA: Record<RelEvent, Partial<Rel>> = {
  attacked: { trust: -30, fear: 18, rivalry: 20 }, fed: { trust: 12 }, groomed: { trust: 8, fear: -2 }, helped: { trust: 10 },
  threatened: { fear: 10, rivalry: 8 }, mated: { trust: 15 }, courted: { trust: 4 }, fled: { rivalry: -4 },
};
export class Relations {
  private ind = new Map<string, Rel>();
  readonly sp: Record<string, Record<string, SpRel>> = {};
  constructor() {
    const ids = Object.keys(SPECIES);
    for (const a of ids) {
      this.sp[a] = {};
      for (const b of ids) {
        const A = SPECIES[a], B = SPECIES[b];
        const eats = B.diet.meat > 0.5 && B.mass > A.mass * 0.25 && a !== b;
        const fear = a === b ? 0 : b === 'kharvos' ? 0.9 : eats ? clamp01(0.3 + Math.log10(B.mass / A.mass + 1) * 0.4) : 0;
        this.sp[a][b] = { tol: a === b ? 0.9 : A.diet.meat < 0.3 && B.diet.meat < 0.3 ? 0.7 : 0.4, fear, ally: 0, sym: a === 'skirl' && b === 'kharvos' ? 0.6 : 0 };
      }
    }
  }
  get(a: string, b: string): Rel {
    let r = this.ind.get(a + '|' + b);
    if (!r) { r = { trust: 30, fear: 0, rivalry: 0, seen: 0 }; this.ind.set(a + '|' + b, r); }
    return r;
  }
  /** a remembered event: how `a` now feels about `b` */
  note(a: string, b: string, e: RelEvent, k = 1, now = 0) {
    const r = this.get(a, b), d = DELTA[e];
    r.trust = clamp(r.trust + (d.trust ?? 0) * k, 0, 100); r.fear = clamp(r.fear + (d.fear ?? 0) * k, 0, 100); r.rivalry = clamp(r.rivalry + (d.rivalry ?? 0) * k, 0, 100); r.seen = now;
  }
  spNote(a: string, b: string, k: Partial<SpRel>) { const s = this.sp[a][b]; for (const key of Object.keys(k) as (keyof SpRel)[]) s[key] = clamp01(s[key] + (k[key] ?? 0)); }
  /** memories fade toward neutral */
  decay(dt: number) { for (const r of this.ind.values()) { r.fear *= 1 - dt * 0.004; r.rivalry *= 1 - dt * 0.002; } }
  forget(id: string) { for (const k of [...this.ind.keys()]) if (k.startsWith(id + '|') || k.endsWith('|' + id)) this.ind.delete(k); }
}
