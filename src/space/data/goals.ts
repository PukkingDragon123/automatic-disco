// MERIDIAN's progression (pure data): one ordered list of goals, each a short log entry in the mission's voice with a
// condition the base sim checks (src/space/rock/sim.ts goalDone) and what it unlocks for the build bar. One new idea
// at a time (V9 pillar 5): the bar starts with three machines and grows a step per goal; locked entries are hidden
// except the next one (a silhouette). Research (the lab) unlocks the late builds.
import type { BuildId, RoomType, DroneKind } from './build';

export type GoalCheck =
  | { k: 'dug'; n: number }
  | { k: 'built'; id: BuildId; n?: number }
  | { k: 'room'; id: RoomType }
  | { k: 'drone'; kind: DroneKind }
  | { k: 'research'; n: number }
  | { k: 'stock'; res: 'water' | 'food' | 'ice' | 'ore' | 'carbon'; n: number };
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
  { id: 'hold', title: 'HOLD THE ROCK', log: 'Keep the crew alive. The fleet comes later.', check: { k: 'stock', res: 'food', n: 40 }, unlock: [] },
];
