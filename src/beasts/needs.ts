// BEASTS (V9 2.4): needs, 0-100, one model for every beast (it replaces the split across game/ai.ts, factory/workers.ts
// and roles.ts WorkerNeeds). Food: a full stomach lasts 10 minutes; eating its fodder per minute keeps it level
// (juveniles eat 1.5x). Rest: 8 minutes of work empty it, 2 minutes in a bed fill it. Comfort: the room's score (0-100)
// against an expectation of 10, +15 per neural tier, + the body's traits. Neural load: 5 per job, 4 per cyber limb, 3
// per sensor, 2 for armour, against the tier's capacity. A need is in the red when food or rest is below 20, comfort
// is below the expectation, or the load is over capacity.
import { clamp } from '../core/rand';

export const NEEDS = {
  /** minutes a full stomach lasts; minutes of work a full rest lasts; minutes in a bed to refill it */
  foodMin: 10, workMin: 8, bedMin: 2,
  /** rest regained per minute idle outside a bed (lying down where it stands) */
  idleRest: 5,
  /** below this food or rest is in the red */
  red: 20,
  /** the comfort expectation: base, per neural tier */
  expectBase: 10, expectPerTier: 15,
  /** comfort follows the room's score at this many points per minute (no flicker walking through a door) */
  comfortRate: 30,
  /** a room-less beast's comfort (out in the open) */
  outdoors: 5,
};
export interface Needs {
  food: number; rest: number;
  /** comfort felt now (follows the room score) */
  comfort: number;
  /** neural load now (recomputed from the jobs and implants) */
  load: number;
}
export const freshNeeds = (): Needs => ({ food: 80, rest: 80, comfort: NEEDS.outdoors, load: 0 });

export interface NeedsEnv {
  /** working this tick (rest drains), in a bed (rest fills) */
  working?: boolean; inBed?: boolean;
  /** the room score where it stands (null outdoors) */
  room?: number | null;
}
/** advance the needs dt seconds; returns the food deficit flag (empty stomach) */
export function tickNeeds(n: Needs, env: NeedsEnv, dt: number): void {
  const m = dt / 60;
  n.food = clamp(n.food - (100 / NEEDS.foodMin) * m, 0, 100);
  if (env.inBed) n.rest = clamp(n.rest + (100 / NEEDS.bedMin) * m, 0, 100);
  else if (env.working) n.rest = clamp(n.rest - (100 / NEEDS.workMin) * m, 0, 100);
  else n.rest = clamp(n.rest + NEEDS.idleRest * m, 0, 100);
  const target = env.room ?? NEEDS.outdoors, step = NEEDS.comfortRate * m;
  n.comfort = Math.abs(target - n.comfort) <= step ? target : n.comfort + Math.sign(target - n.comfort) * step;
}
/** eat `units` of fodder: each fills 100 / (fodder per minute x 10) points */
export function feed(n: Needs, units: number, fodderPerMin: number): number {
  const per = 100 / (Math.max(0.1, fodderPerMin) * NEEDS.foodMin), room = 100 - n.food, eat = Math.min(units, Math.ceil(room / per - 1e-9));
  n.food = clamp(n.food + eat * per, 0, 100);
  return eat;
}
/** how many fodder units it wants now to be full */
export const hunger = (n: Needs, fodderPerMin: number) => Math.floor((100 - n.food) / (100 / (Math.max(0.1, fodderPerMin) * NEEDS.foodMin)));
export const expectation = (tier: number, trait: number) => Math.max(0, NEEDS.expectBase + NEEDS.expectPerTier * tier + trait);

export interface NeedState { food: boolean; rest: boolean; comfort: boolean; load: boolean }
/** which needs are in the red */
export function reds(n: Needs, expect: number, capacity: number): NeedState {
  return { food: n.food < NEEDS.red, rest: n.rest < NEEDS.red, comfort: n.comfort < expect, load: n.load > capacity };
}
export const redCount = (r: NeedState) => (r.food ? 1 : 0) + (r.rest ? 1 : 0) + (r.comfort ? 1 : 0) + (r.load ? 1 : 0);
