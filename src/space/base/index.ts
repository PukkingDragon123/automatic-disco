// The ship hub's public face (see V6.md, SHIP): the hub screen and its API, the deck plan, and openShipHub (MERIDIAN's
// flow, src/space/flow.ts, registers the opener and the lander).
export { ShipHub, onHub, currentHub, type HubRoom, type HubOpts, type HubMode } from './hub';
export { ROOMS, ROOM_IDS, roomAt, roomCam, overviewCam, SHIP_NAME, SHIP_REG, WALL_H, type RoomId } from './layout';
export type { RoomAction } from './chrome';
export type { Breach } from './breach';

let opener: ((fromPlanet: boolean) => void) | null = null;
/** the flow (src/space/flow.ts) registers how the hub is opened (it owns the engine and the run) */
export function setShipHubOpener(fn: (fromPlanet: boolean) => void) { opener = fn; }
/** open the ship hub; from the planet (the SHIP AI LINK) it goes over the paused game and BACK DOWN returns */
export function openShipHub(fromPlanet = false) { if (opener) opener(fromPlanet); else console.warn('openShipHub: no opener registered (flow.ts)'); }
/** SHIP TYCOON v8: the flow can open the hub (the dock's SHIP slot opens the managed ship itself, not the miniature) */
export function hasShipHubOpener() { return !!opener; }

/** v7: what the bridge's MONITOR panel needs from the flow (the run's system, the world chosen, the landing) */
export interface ShipLander {
  /** the run's seed (the system's worlds come from it); starts a run when there is none */
  runSeed(): number;
  /** the world the run is on (null before the first landing) */
  planet(): import('../compat').Planet | null;
  /** choose the world and land the pod in a region of it */
  land(planetSeed: number, r: import('../compat').PRegion): void;
  /** the region seeds on this world that already hold a settlement you have been to (a CONTINUE goes back down there) */
  homes?(): number[];
  /** MENU v8: the landing site picked on the title's NEW EXPEDITION (the monitor selects it on that world) */
  prefSite?(): { world: number; region: number } | null;
  /** false: a site already dropped on is not offered as RETURN TO (MERIDIAN: the surface is not played here) */
  canReturn?: boolean;
}
let lander: ShipLander | null = null;
/** the flow registers it */
export function setShipLander(l: ShipLander) { lander = l; }
export function shipLander(): ShipLander | null { return lander; }
