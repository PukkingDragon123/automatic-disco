// What can be built in the asteroid (pure data): machines, furniture, the room types (the old ship's tycoon sections:
// quarters, mess, lab, medbay, workshop, cargo) and the two drones with their parts. Rates are per SECOND of base time
// (1x = one real second). Footprints are in 2 m tiles (w along x, h along z), turned by 90 degree steps.
// The base sim (src/space/rock/sim.ts) reads these; the build bar (src/space/ui/hud.ts) shows them in UNLOCK order.
import type { Cost, Mat } from './res';

export type BuildId = 'electrolyzer' | 'ice_melter' | 'solar' | 'rtg' | 'battery' | 'water_tank' | 'hydroponics' | 'drone_bay'
  | 'bunk' | 'mess_table' | 'lab_bench' | 'med_bed' | 'storage_rack' | 'fabricator' | 'door';
export type RoomType = 'quarters' | 'mess' | 'lab' | 'medbay' | 'workshop' | 'cargo';
export type Cat = 'life' | 'power' | 'crew' | 'robots';

export interface BuildDef {
  id: BuildId; name: string; model: string; cat: Cat;
  w: number; h: number; cost: Cost;
  /** seconds of work at build skill 3 */
  work: number;
  /** power: + makes, - draws (kW = kJ per second) while running */
  kw: number;
  /** what it eats and makes per second while running (water in L, o2 in m3, ice in kg, food in meals) */
  use?: Partial<Record<'water' | 'ice' | 'carbon', number>>;
  make?: Partial<Record<'water' | 'o2' | 'food', number>>;
  /** stores: adds capacity */
  store?: Partial<Record<'water' | 'power' | Mat, number>>;
  /** solar wings stand on the crust (a crust tile with a dug tile beside it); everything else on dug floor */
  onCrust?: boolean;
  /** furniture that makes a room type work */
  room?: RoomType;
  /** a crew member works it (hydroponics are tended, the lab bench researched) */
  staffed?: boolean;
  desc: string;
  /** status lamp node and moving parts (model nodes) */
  anim?: { spin?: string; tilt?: string };
}
const D = (d: BuildDef) => d;
export const BUILD: Record<BuildId, BuildDef> = {
  ice_melter: D({ id: 'ice_melter', name: 'ICE MELTER', model: 'space/ice_melter', cat: 'life', w: 1, h: 1, cost: { ore: 14, carbon: 4 }, work: 14, kw: -1.2,
    use: { ice: 0.1 }, make: { water: 1.0 }, desc: 'Melts mined ice into water: 1 kg of ice gives 10 L. Draws 1.2 kW.' }),
  electrolyzer: D({ id: 'electrolyzer', name: 'ELECTROLYZER', model: 'space/electrolyzer', cat: 'life', w: 1, h: 1, cost: { ore: 20, carbon: 6 }, work: 18, kw: -1.0,
    use: { water: 0.12 }, make: { o2: 0.11 }, anim: { spin: 'fan' }, desc: 'Splits water into oxygen (vented H2). Feeds the air of the tunnels round it. Draws 1 kW.' }),
  solar: D({ id: 'solar', name: 'SOLAR WING', model: 'space/solar', cat: 'power', w: 1, h: 1, cost: { ore: 10, carbon: 4 }, work: 10, kw: 2.2, onCrust: true,
    anim: { tilt: 'wing' }, desc: 'Mounts on the outer crust beside a tunnel. 2.2 kW while the sun is up; nothing at night.' }),
  battery: D({ id: 'battery', name: 'BATTERY BANK', model: 'space/battery', cat: 'power', w: 1, h: 1, cost: { ore: 12, carbon: 10 }, work: 12, kw: 0,
    store: { power: 900 }, desc: 'Stores 900 kJ: the night shift runs on what the day put away.' }),
  water_tank: D({ id: 'water_tank', name: 'WATER TANK', model: 'space/water_tank', cat: 'life', w: 1, h: 1, cost: { ore: 16 }, work: 12, kw: 0,
    store: { water: 240 }, desc: 'Holds 240 L more water.' }),
  hydroponics: D({ id: 'hydroponics', name: 'HYDROPONICS', model: 'space/hydroponics', cat: 'life', w: 2, h: 1, cost: { ore: 18, carbon: 8, ice: 6 }, work: 20, kw: -0.8,
    use: { water: 0.04 }, make: { food: 0.022, o2: 0.012 }, staffed: true, desc: 'Grow racks under lamps: a meal every 45 s while tended, a little oxygen. Needs water and 0.8 kW.' }),
  rtg: D({ id: 'rtg', name: 'RTG', model: 'space/rtg', cat: 'power', w: 1, h: 1, cost: { ore: 40, carbon: 24 }, work: 30, kw: 2.6,
    desc: 'A radioisotope generator: 2.6 kW day and night, forever. Costly.' }),
  drone_bay: D({ id: 'drone_bay', name: 'DRONE BAY', model: 'space/drone_bay', cat: 'robots', w: 2, h: 1, cost: { ore: 30, carbon: 12 }, work: 26, kw: -0.4,
    desc: 'Fabricates drone parts and charges drones. Draws more while it prints.' }),
  bunk: D({ id: 'bunk', name: 'BUNK', model: 'space/bunk', cat: 'crew', w: 1, h: 1, cost: { ore: 6, carbon: 2 }, work: 6, kw: 0, room: 'quarters',
    desc: 'Two berths and a locker. Rest here is twice as fast as on the lander floor.' }),
  mess_table: D({ id: 'mess_table', name: 'MESS TABLE', model: 'space/mess_table', cat: 'crew', w: 1, h: 1, cost: { ore: 6 }, work: 6, kw: 0, room: 'mess',
    desc: 'A meal at a table lifts morale.' }),
  lab_bench: D({ id: 'lab_bench', name: 'LAB BENCH', model: 'space/lab_bench', cat: 'crew', w: 1, h: 1, cost: { ore: 10, carbon: 4, ice: 2 }, work: 10, kw: -0.3, room: 'lab', staffed: true,
    desc: 'Core samples and survey data: research unlocks the RTG, the medbay and the workshop.' }),
  med_bed: D({ id: 'med_bed', name: 'MED BED', model: 'space/med_bed', cat: 'crew', w: 1, h: 1, cost: { ore: 8, carbon: 4 }, work: 8, kw: -0.1, room: 'medbay',
    desc: 'The hurt heal four times as fast here.' }),
  storage_rack: D({ id: 'storage_rack', name: 'STORAGE RACK', model: 'space/storage_rack', cat: 'crew', w: 1, h: 1, cost: { ore: 8 }, work: 6, kw: 0, room: 'cargo',
    store: { ore: 120, ice: 120, carbon: 120 }, desc: 'Shelves for 120 kg each of ore, ice and carbon.' }),
  fabricator: D({ id: 'fabricator', name: 'FABRICATOR', model: 'space/fabricator', cat: 'robots', w: 1, h: 1, cost: { ore: 16, carbon: 8 }, work: 14, kw: -0.2, room: 'workshop',
    desc: 'A workshop printer: drone parts print 40% faster with one in the base.' }),
  door: D({ id: 'door', name: 'BULKHEAD', model: 'space/door', cat: 'crew', w: 1, h: 1, cost: { ore: 6 }, work: 5, kw: 0,
    desc: 'Closes a room off from the tunnels.' }),
};

export interface RoomDef { id: RoomType; name: string; needs: { id: BuildId; n: number }[]; min: number; desc: string; bonus: string; tint: string }
export const ROOMS: Record<RoomType, RoomDef> = {
  quarters: { id: 'quarters', name: 'QUARTERS', needs: [{ id: 'bunk', n: 1 }], min: 4, tint: '#4472ad', desc: 'Where the crew sleep.', bonus: 'Rest x2 on a bunk, +morale' },
  mess: { id: 'mess', name: 'MESS', needs: [{ id: 'mess_table', n: 1 }], min: 4, tint: '#c19e3b', desc: 'Where the crew eat.', bonus: 'Meals here give +15 morale' },
  lab: { id: 'lab', name: 'LAB', needs: [{ id: 'lab_bench', n: 1 }], min: 4, tint: '#62a88f', desc: 'Research.', bonus: 'Research +50%' },
  medbay: { id: 'medbay', name: 'MEDBAY', needs: [{ id: 'med_bed', n: 1 }], min: 4, tint: '#cf6066', desc: 'Healing.', bonus: 'Healing x4 on a bed' },
  workshop: { id: 'workshop', name: 'WORKSHOP', needs: [{ id: 'fabricator', n: 1 }], min: 4, tint: '#de8f4e', desc: 'Fabrication.', bonus: 'Drone parts print 40% faster' },
  cargo: { id: 'cargo', name: 'CARGO', needs: [{ id: 'storage_rack', n: 1 }], min: 4, tint: '#8e9190', desc: 'Storage.', bonus: 'Racks hold 50% more' },
};
export const ROOM_IDS = Object.keys(ROOMS) as RoomType[];

// ---- robots (V9: expensive): parts printed at a drone bay, then assembled there by a crew member
export type DroneKind = 'miner' | 'hauler';
export type PartId = 'frame' | 'drill' | 'motor' | 'cell' | 'bed';
export interface PartDef { id: PartId; name: string; cost: Cost; print: number; desc: string }
export const PARTS: Record<PartId, PartDef> = {
  frame: { id: 'frame', name: 'CHASSIS FRAME', cost: { ore: 22 }, print: 22, desc: 'Welded box-section frame and track mounts.' },
  drill: { id: 'drill', name: 'DRILL HEAD', cost: { ore: 14, carbon: 6 }, print: 26, desc: 'A fluted carbide bit on a geared boom.' },
  motor: { id: 'motor', name: 'DRIVE MOTOR', cost: { ore: 10, carbon: 4 }, print: 18, desc: 'Hub motors and a reduction gearbox.' },
  cell: { id: 'cell', name: 'POWER CELL', cost: { carbon: 12, ice: 4 }, print: 20, desc: 'A carbon-anode cell pack, ice-cooled.' },
  bed: { id: 'bed', name: 'CARGO TUB', cost: { ore: 16 }, print: 16, desc: 'A ribbed tipping tub on a hinge.' },
};
export interface DroneDef { kind: DroneKind; name: string; tag: string; model: string; parts: PartId[]; assemble: number; desc: string; speed: number }
export const DRONES: Record<DroneKind, DroneDef> = {
  miner: { kind: 'miner', name: 'MINER DRONE', tag: 'M-1', model: 'space/drone_miner', parts: ['frame', 'drill', 'motor', 'cell'], assemble: 16, speed: 1.6,
    desc: 'Digs marked rock, ice and carbon at 1.6x a good digger. No air, no food: it recharges at its bay.' },
  hauler: { kind: 'hauler', name: 'HAULER DRONE', tag: 'H-2', model: 'space/drone_hauler', parts: ['frame', 'bed', 'motor', 'cell'], assemble: 14, speed: 2.2,
    desc: 'Carries dug ore, ice and carbon to storage, three heaps a trip. Recharges at its bay.' },
};
