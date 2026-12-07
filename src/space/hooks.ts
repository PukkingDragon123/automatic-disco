// Hooks for MERIDIAN's round 4 (V9 section 5: the fleet, the starmap, battles, trade). Not built here: this file is the
// typed seam they plug into, so none of them needs to reach into the base's sim. The base screen fills `hooks.base`
// while it runs (null otherwise) and calls the optional callbacks; a later module registers itself with `useHook`.
//
//   import { hooks, useHook } from '../hooks';
//   useHook('starmap', { open: () => ..., route: () => ... });     // src/space/starmap/** (R4)
//   const ore = hooks.base?.stock().ore;                            // read the base's stores
//   hooks.base?.pay({ ore: 40, carbon: 12 })                        // spend them (false when short)
import type { CrewId } from './crew/roster';
import type { DroneKind } from './data/build';
import type { Mat, Cost } from './data/res';

/** what the running base exposes to other systems */
export interface BaseApi {
  seed: number;
  /** base time, seconds */
  time(): number;
  stock(): { water: number; power: number; food: number; ore: number; ice: number; carbon: number; o2tank: number; data: number };
  canPay(c: Cost): boolean;
  pay(c: Cost): boolean;
  /** deliver material into storage (capped by the base's capacity) */
  give(m: Mat, n: number): void;
  crew(): { id: CrewId; alive: boolean; health: number }[];
  drones(): { id: number; kind: DroneKind }[];
  /** run the base sim for dt seconds while another screen (the starmap, a battle) is on top: one clock for both */
  tick?(dt: number): void;
  /** why the mission is lost (crew dead, air gone), or null */
  lost?(): string | null;
}
/** a ship in the fleet (R4: built at a shipyard the base unlocks) */
export interface FleetShip { id: string; name: string; hull: number; crew: CrewId[] }
export interface FleetHook { ships(): FleetShip[]; /** a new hull laid down with base materials */ build?(kind: string, cost: Cost): FleetShip | null }
/** a body on the starmap: the home rock is `home` */
export interface StarBody { id: string; name: string; kind: 'asteroid' | 'planet' | 'station' | 'derelict'; pos: [number, number] }
export interface StarmapHook { bodies(): StarBody[]; /** open the starmap screen over the base */ open?(): void }
export interface BattleHook { /** a raid or a boarding: resolves to losses applied to the base */ start?(enemy: string): Promise<{ crewLost: CrewId[]; cost: Cost }> }
export interface TradeOffer { give: Cost; get: Cost; from: string }
export interface TradeHook { offers(): TradeOffer[]; accept?(o: TradeOffer): boolean }

export interface Hooks {
  base: BaseApi | null;
  fleet: FleetHook | null; starmap: StarmapHook | null; battle: BattleHook | null; trade: TradeHook | null;
  /** an objective was met (data/goals.ts id): R4 chains its own goals after 'hold' */
  onGoal?: (id: string) => void;
}
export const hooks: Hooks = { base: null, fleet: null, starmap: null, battle: null, trade: null };
export function useHook<K extends 'fleet' | 'starmap' | 'battle' | 'trade'>(k: K, impl: Hooks[K]) { hooks[k] = impl; }
