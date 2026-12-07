// BEASTS: growing up and growing old (V9 2.3, with the lead's long-lived beasts: about 3 hours of play). Gestation
// 3:00; a newborn grows up over 6:00 eating 1.5x and cannot work; litter 1 (2 if small); 4:00 between litters. A beast
// lives about 3 h (+-10% by its genome); past three quarters of that it is an elder and works at -30% (V9's "-30%
// work after 45" of 60 minutes, scaled to the long life); only past its lifespan can age kill it, at 0.5%/min, so
// in a normal colony age seldom kills: fights, starvation, injuries and going rogue do. Health 0-100: an empty
// stomach costs 5/min, injuries what they cost; fed and rested it heals 2/min.
import { hashi } from '../core/rand';

export const AGE = {
  gestation: 180, grow: 360, juvFood: 1.5, cooldown: 240,
  /** lifespan (s) and its spread by genome */
  life: 180 * 60, lifeSpread: 0.1,
  elderAt: 3 / 4, elderWork: 0.7,
  /** chance per minute of dying of age once past the lifespan */
  oldHazard: 0.005,
  starve: 5, heal: 2,
};
export type Stage = 'juvenile' | 'adult' | 'elder';
export type DeathCause = 'age' | 'starvation' | 'injury' | 'fight' | 'rogue';

export const lifespanOf = (seed: number) => Math.round(AGE.life * (1 - AGE.lifeSpread + (hashi(seed, 0x11fe) / 4294967296) * 2 * AGE.lifeSpread));
export const stageOf = (ageS: number, lifespan: number): Stage => (ageS < AGE.grow ? 'juvenile' : ageS >= lifespan * AGE.elderAt ? 'elder' : 'adult');
/** 0..1 grown (a juvenile's size and appetite follow it) */
export const grownOf = (ageS: number) => Math.min(1, ageS / AGE.grow);
export const ageWork = (st: Stage) => (st === 'juvenile' ? 0 : st === 'elder' ? AGE.elderWork : 1);
export const appetite = (st: Stage) => (st === 'juvenile' ? AGE.juvFood : 1);
/** the chance it dies of age in the next dt seconds */
export const ageHazard = (ageS: number, lifespan: number, dt: number) => (ageS < lifespan ? 0 : 1 - Math.pow(1 - AGE.oldHazard, dt / 60));
