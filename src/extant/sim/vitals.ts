// EXTANT vitals (DESIGN.md 4): energy and fat, protein, hydration, stamina, body temperature, fatigue, blood and
// wounds by region (bleeding, infection), broken legs, toxin and illness, breath under water, age. Health falls from
// whatever is failing and the death cause is the harm that did the most of it. Pure data; rates per second.
import type { SpeciesDef } from './species';
import { stageOf } from './species';
import type { Yield } from './stomach';
import { tk, type Genome } from './genome';
import { clamp } from '../../core/rand';

export type Cause = 'starvation' | 'thirst' | 'predation' | 'bleeding' | 'drowning' | 'disease' | 'old age' | 'exposure';
export interface Wound { region: string; bleed: number; infect: number; size: number }
export interface VitalEnv {
  /** 0 rest, 1 walk, 2 trot, 3 sprint, 3.5 fight */
  activity: number;
  /** air temperature here (°C) after shade, water and night */
  airT: number;
  /** water depth over the body's height (≥ 1: the head is under) */
  submerged: number;
  sleeping: boolean; den: boolean;
  /** dry-season and heat thirst multiplier */
  thirst: number;
  /** life fraction 0..1 */
  age: number;
}

export class Vitals {
  energy = 75; fat = 20; protein = 60; hydration = 80; stamina = 100; bodyT = 0; fatigue = 15;
  blood = 100; health = 100; toxin = 0; illness = 0; breath = 1;
  wounds: Wound[] = []; broken = new Set<string>();
  alive = true; cause: Cause | null = null;
  /** harm accumulated per cause (the death cause is the largest) */
  private harm: Partial<Record<Cause, number>> = {};
  /** how much of the sustained harm this tick (HUD warnings) */
  readonly warn = { hunger: false, thirst: false, bleed: false, cold: false, hot: false, tired: false, sick: false, drown: false };
  constructor(readonly sp: SpeciesDef, readonly g: Genome) {}

  hurt(amount: number, c: Cause) { if (!this.alive || amount <= 0) return; this.health -= amount; this.harm[c] = (this.harm[c] ?? 0) + amount; }
  /** a wound at a region: damage now, bleeding after; blunt blows to a leg can break it */
  wound(region: string, dmg: number, bleed: number, blunt = false) {
    this.hurt(dmg, 'predation');
    if (bleed > 0.02) { const w = this.wounds.find((x) => x.region === region); if (w) { w.bleed += bleed; w.size += dmg * 0.01; } else this.wounds.push({ region, bleed, infect: 0, size: dmg * 0.01 }); }
    if (blunt && region.startsWith('leg') && dmg > 18 && Math.random() < 0.5) this.broken.add(region);
  }
  get speedK() { return (this.broken.size ? 0.55 : 1) * (this.fatigue > 85 ? 0.75 : 1) * (this.health < 25 ? 0.8 : 1) * (this.energy <= 0 && this.fat <= 0 ? 0.7 : 1); }
  get bleeding() { let s = 0; for (const w of this.wounds) s += w.bleed; return s; }

  tick(dt: number, e: VitalEnv, y: Yield, mass: number) {
    if (!this.alive) return;
    const g = this.g, W = this.warn, k = 1000 / Math.max(1, mass);
    // ---- intake
    this.energy += y.val * k; this.protein = Math.min(100, this.protein + y.prot * k * 5); this.hydration = Math.min(100, this.hydration + y.water * (100 / (mass * 0.06)));
    this.toxin += y.tox * k * 0.06;
    if (this.energy > 100) { this.fat = Math.min(60, this.fat + (this.energy - 100) * 0.5); this.energy = 100; }
    // ---- burn: rest 100 % per 18 min, more when active, cold or growing
    const metab = tk(g, 'metab', 0.85, 1.15), grow = e.age < 0.4 ? 1.15 : 1;
    const act = [1, 1.25, 1.7, 3, 3.4][Math.min(4, Math.floor(e.activity + 0.01))] ?? 1;
    const cold = Math.max(0, -this.bodyT) * 0.08;
    let burn = (100 / 1080) * act * metab * grow * (e.sleeping ? 0.6 : 1) * (1 + cold);
    if (this.energy <= 20 && this.fat > 0) { const f = Math.min(this.fat, burn * dt * 0.6); this.fat -= f; burn -= (f / dt) * 1.2; }
    this.energy = Math.max(0, this.energy - burn * dt);
    W.hunger = this.energy < 22;
    if (this.energy <= 0 && this.fat <= 0) this.hurt(0.25 * dt, 'starvation');
    // ---- water: 100 % per 14 min at rest, faster in heat, the dry season and when working
    const hot = Math.max(0, this.bodyT);
    this.hydration = Math.max(0, this.hydration - (100 / 840) * e.thirst * (0.8 + act * 0.2) * (1 + hot * 0.12) * dt);
    W.thirst = this.hydration < 25;
    if (this.hydration <= 0) this.hurt(0.4 * dt, 'thirst');
    // ---- temperature: a big body changes slowly; outside the comfort band it drifts
    const [lo, hi] = this.sp.temp, tolH = (Number(g.heat ?? 0.5) - 0.5) * 8, tolC = (Number(g.cold ?? 0.5) - 0.5) * 8;
    const target = e.airT > hi + tolH ? (e.airT - hi - tolH) * 0.5 : e.airT < lo - tolC ? (e.airT - lo + tolC) * 0.5 : 0;
    this.bodyT += (target + (e.activity >= 3 ? 1.5 : 0) - this.bodyT) * Math.min(1, dt * 0.6 / Math.cbrt(mass / 60));
    W.hot = this.bodyT > 2.5; W.cold = this.bodyT < -2.5;
    if (Math.abs(this.bodyT) > 5) this.hurt((Math.abs(this.bodyT) - 5) * 0.08 * dt, 'exposure');
    // ---- stamina
    const st = tk(g, 'stamina', 0.8, 1.25);
    if (e.activity >= 3) this.stamina = Math.max(0, this.stamina - (e.activity > 3 ? 9 : 12) / st * dt);
    else this.stamina = Math.min(100 - Math.max(0, this.fatigue - 70), this.stamina + (e.activity < 1 ? 12 : 6) * st * (this.energy < 10 ? 0.5 : 1) * dt);
    // ---- fatigue and sleep
    if (e.sleeping) this.fatigue = Math.max(0, this.fatigue - (e.den ? 5 : 2.6) * dt);
    else this.fatigue = Math.min(100, this.fatigue + (100 / 660) * (0.7 + act * 0.3) * dt);
    W.tired = this.fatigue > 80;
    // ---- breath under water
    const hold = this.sp.aquatic ? 70 : 14;
    if (e.submerged >= 1 && !this.sp.aquatic) this.breath = Math.max(0, this.breath - dt / hold);
    else this.breath = Math.min(1, this.breath + dt * 0.25);
    W.drown = this.breath < 0.5;
    if (this.breath <= 0) this.hurt(7 * dt, 'drowning');
    // ---- wounds: bleeding clots, infection creeps into open wounds (faster in mud and rot), illness follows
    let bl = 0;
    for (const w of this.wounds) {
      bl += w.bleed;
      w.bleed = Math.max(0, w.bleed - (0.012 + this.protein * 0.0003) * (e.sleeping ? 2 : 1) * dt);
      w.infect += (w.size * 0.004 + this.toxin * 0.002) * (1.6 - tk(g, 'immune', 0.7, 1.3)) * dt;
      w.size = Math.max(0, w.size - 0.004 * dt * (this.protein / 60));
      if (w.infect > 1) this.illness += 0.3 * dt;
    }
    this.wounds = this.wounds.filter((w) => w.bleed > 0.001 || w.size > 0.01 || w.infect > 0.05);
    this.blood = Math.min(100, this.blood - bl * dt * 6 + (bl < 0.01 ? 0.35 * dt : 0));
    W.bleed = bl > 0.05;
    if (this.blood < 60) this.hurt((60 - this.blood) * 0.02 * dt, 'bleeding');
    // ---- toxin and illness
    this.toxin = Math.max(0, this.toxin - 0.008 * dt);
    if (this.toxin > 0.7) this.illness += (this.toxin - 0.7) * 0.8 * dt;
    this.illness = Math.max(0, this.illness - 0.06 * tk(g, 'immune', 0.6, 1.4) * dt);
    W.sick = this.illness > 15 || this.toxin > 0.6;
    if (this.illness > 20) this.hurt((this.illness - 20) * 0.012 * dt, 'disease');
    // ---- old age: no healing in the elder stage, then a slow decline
    const elder = stageOf(e.age) === 'elder';
    if (elder) this.hurt(((e.age - 0.85) / 0.15) * 0.35 * dt, 'old age');
    // ---- healing when nothing is failing
    if (!elder && this.energy > 15 && this.hydration > 15 && bl < 0.05 && this.illness < 10)
      this.health = Math.min(100, this.health + (0.12 + this.protein * 0.002) * (e.sleeping ? 2.5 : 1) * dt);
    if (this.broken.size && this.protein > 30 && Math.random() < dt * 0.006) this.broken.delete([...this.broken][0]);
    this.energy = clamp(this.energy, 0, 100);
    if (e.age >= 1) this.hurt(100, 'old age');
    if (this.blood < 35) this.hurt(100, 'bleeding');
    if (this.health <= 0) this.die();
  }
  die(c?: Cause) {
    if (!this.alive) return;
    this.alive = false; this.health = 0;
    if (c) { this.cause = c; return; }
    let best: Cause = 'predation', v = -1;
    for (const [k, x] of Object.entries(this.harm)) if (x > v) { v = x; best = k as Cause; }
    this.cause = best;
  }
}
