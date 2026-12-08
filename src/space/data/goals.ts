// MERIDIAN's progression (pure data): one ordered list of goals, each a short log entry in the mission's voice with a
// condition the base sim checks (src/space/rock/sim.ts goalDone) and what it unlocks for the build bar. One new idea
// at a time (V9 pillar 5): the bar starts with three machines and grows a step per goal; locked entries are hidden
// except the next one (a silhouette). Research (the lab) unlocks the late builds. After HOLD THE ROCK the curve climbs
// through the sector: the star map, a first cargo sold, a claim, a second hull, three nodes, then the five that win.
import type { BuildId, RoomType, DroneKind } from './build';

export type GoalCheck =
  | { k: 'dug'; n: number }
  | { k: 'built'; id: BuildId; n?: number }
  | { k: 'room'; id: RoomType }
  | { k: 'drone'; kind: DroneKind }
  | { k: 'research'; n: number }
  | { k: 'stock'; res: 'water' | 'food' | 'ice' | 'ore' | 'carbon'; n: number }
  | { k: 'fleet'; what: FleetWhat; n: number };
/** the sector's side of the curve (the fleet system answers through FLEET_PROGRESS; 0 until it is bound) */
export type FleetWhat = 'seen' | 'trades' | 'claims' | 'ships' | 'held';
export const FLEET_PROGRESS: { get: (w: FleetWhat) => number } = { get: () => 0 };
export interface Goal {
  id: string; title: string; log: string; check: GoalCheck;
  unlock: (BuildId | `room:${RoomType}` | `drone:${DroneKind}`)[];
}
export const START_UNLOCKS: Goal['unlock'] = ['ice_melter', 'electrolyzer', 'solar'];
export const GOALS: Goal[] = [
  { id: 'dig', title: 'DIG IN', log: 'Mark rock to dig. Ice first: we need water before air.', check: { k: 'dug', n: 8 }, unlock: [] },
  { id: 'ice', title: 'MELT ICE', log: 'Build an ice melter on the tunnel floor.', check: { k: 'built', id: 'ice_melter' }, unlock: ['water_tank'] },
  { id: 'air', title: 'MAKE AIR', log: 'An electrolyzer splits water into oxygen.', check: { k: 'built', id: 'electrolyzer' }, unlock: ['battery'] },
  { id: 'sun', title: 'CATCH THE SUN', log: 'Mount a solar wing on the crust beside a tunnel.', check: { k: 'built', id: 'solar' }, unlock: ['hydroponics'] },
  { id: 'grow', title: 'GROW FOOD', log: 'Hydroponic racks: the rations will not last.', check: { k: 'built', id: 'hydroponics' }, unlock: ['bunk', 'room:quarters', 'door'] },
  { id: 'sleep', title: 'QUARTERS', log: 'Draw a room round a bunk. Sleep comes easier.', check: { k: 'room', id: 'quarters' }, unlock: ['mess_table', 'room:mess', 'drone_bay'] },
  { id: 'bay', title: 'DRONE BAY', log: 'A bay to print drones. They are dear: ore and carbon.', check: { k: 'built', id: 'drone_bay' }, unlock: ['drone:miner', 'storage_rack', 'room:cargo'] },
  { id: 'miner', title: 'FIRST DRONE', log: 'Print and assemble a miner drone.', check: { k: 'drone', kind: 'miner' }, unlock: ['drone:hauler', 'lab_bench', 'room:lab'] },
  { id: 'lab', title: 'A LAB', log: 'A lab bench in a lab room: research opens the rest.', check: { k: 'room', id: 'lab' }, unlock: [] },
  { id: 'research', title: 'SURVEY', log: 'Research 30 data at the lab bench.', check: { k: 'research', n: 30 }, unlock: ['rtg', 'med_bed', 'room:medbay', 'fabricator', 'room:workshop'] },
  { id: 'hold', title: 'HOLD THE ROCK', log: 'Forty rations in store: the rock can feed itself while the cutter is out.', check: { k: 'stock', res: 'food', n: 40 }, unlock: [] },
  // the sector (src/space/starmap, src/space/fleet): the climb from one rock to the five nodes that win the mission
  { id: 'sector', title: 'THE SECTOR', log: 'Open the star map (M). Stations, lanes, the Red Thirteen: hold five nodes and the sector is ours.', check: { k: 'fleet', what: 'seen', n: 1 }, unlock: [] },
  { id: 'trade', title: 'FIRST CARGO', log: 'Load ore or ice into the cutter at the rock and sell it at a station. Credits buy parts.', check: { k: 'fleet', what: 'trades', n: 1 }, unlock: [] },
  { id: 'claim', title: 'STAKE A CLAIM', log: 'Clear a field of pirates and light a claim beacon there (3 parts). Held ground ships its yield home.', check: { k: 'fleet', what: 'claims', n: 1 }, unlock: [] },
  { id: 'hull', title: 'A SECOND HULL', log: 'Lay down a frigate at a yard: more guns for the garrisons, more hold for the cargo.', check: { k: 'fleet', what: 'ships', n: 2 }, unlock: [] },
  { id: 'three', title: 'THREE NODES', log: 'Three nodes held. The pirates will lay siege to them: relieve every siege inside three minutes.', check: { k: 'fleet', what: 'held', n: 3 }, unlock: [] },
  { id: 'five', title: 'HOLD FIVE', log: 'Five nodes held and the sector answers to the rock. Break Corsair Rock if the fields will not do.', check: { k: 'fleet', what: 'held', n: 5 }, unlock: [] },
];
