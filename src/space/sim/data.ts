// SHIP TYCOON v8 · the numbers (pure data). The MERIDIAN as a management game: after the lockdown every deck is sealed
// but the lab; each SECTION (the nine rooms and the spine corridor) is repaired open with parts and data, needs free
// power to run, holds crew posts and module bays, and makes something per minute (power bars, oxygen, rations, data,
// parts, morale). Three levels per room; modules are built into its bays. The unlock order is a tutorial curve:
// LAB (start) > CORRIDOR > AI CORE > ENGINEERING > BRIDGE > HANGAR (the pod, the first drop) > MEDBAY > QUARTERS >
// MESS > CARGO. Rates are per minute of ship time at 1x (one real minute).
import type { RoomId } from '../base/layout';
import type { Skill } from '../crew/skills';

export type SecId = RoomId | 'corridor';
export const SEC_IDS: SecId[] = ['lab', 'corridor', 'core', 'engineering', 'bridge', 'workshop', 'medbay', 'quarters', 'mess', 'cargo'];
/** the stocks the ship keeps (power is a capacity in bars, morale is the crew's own) */
export type ResK = 'o2' | 'food' | 'data' | 'parts';
export const RES_KEYS: ResK[] = ['o2', 'food', 'data', 'parts'];
export type OutK = ResK | 'morale' | 'power';
export interface Cost { parts?: number; data?: number; food?: number }

export interface ResInfo { name: string; short: string; icon: string; unit: string; desc: string }
export const RES: Record<OutK | 'crew', ResInfo> = {
  power: { name: 'POWER', short: 'PWR', icon: 'battery', unit: 'bars', desc: 'Reactor output, shared out in bars. Every working room draws bars; a room short of power runs slower. ENGINEERING restarts the reactor.' },
  o2: { name: 'OXYGEN', short: 'O2', icon: 'o2', unit: '%', desc: 'The breathable reserve. Each crew member aboard uses 0.5% a minute; the lab\'s algae tanks and engineering\'s life support make it.' },
  food: { name: 'RATIONS', short: 'FOOD', icon: 'meal', unit: '', desc: 'Meals in store. Each crew member aboard eats 0.4 a minute. The MESS cooks more; run out and morale collapses.' },
  data: { name: 'DATA', short: 'DATA', icon: 'flask', unit: '', desc: 'Research data from the lab, the core and the bridge\'s sensors. Repairs and upgrades need it.' },
  parts: { name: 'PARTS', short: 'PARTS', icon: 'gear', unit: '', desc: 'Spare parts: plate, cable, fasteners. Every repair, module and upgrade is paid in parts. The lab\'s bench printer and the HANGAR\'s fabricator make them; salvage strips them from sealed decks.' },
  morale: { name: 'MORALE', short: 'MOR', icon: 'heart', unit: '%', desc: 'How the crew is holding up. The lockdown wears it down; quarters, the mess and the medbay lift it. Low morale slows every room.' },
  crew: { name: 'CREW', short: 'CREW', icon: 'worker', unit: '', desc: 'People free to work. The lockdown trapped six of the eight behind sealed bulkheads: open their decks to free them.' },
};
/** storage before the hold is open (CARGO raises it) */
export const CAP: Record<ResK, number> = { o2: 100, food: 140, data: 240, parts: 220 };
export const CAP_CARGO: Record<ResK, number> = { o2: 0, food: 160, data: 160, parts: 280 };
/** what one crew member aboard uses a minute */
export const USE = { o2: 0.5, food: 0.4 };
/** the emergency cells: power bars before the reactor is back */
export const CELLS = 3;
/** morale drift a minute while the ship is in lockdown (the strain) */
export const STRAIN = -0.3;

export interface SecDef {
  id: SecId; name: string; short: string; order: number;
  /** one line: what it is for */
  role: string;
  /** what opening it does, in a few words (the sealed plate and the objective) */
  opens: string;
  /** the repair (opening it): cost, crew work seconds (a mechanic halves it), bars it needs free, sections first */
  repair: { cost: Cost; work: number; power: number; needs: SecId[] };
  /** a one-off salvage while sealed: parts stripped from the wreck at its door (work seconds) */
  salvage: number;
  /** output per minute at level 1 on full power; crew-run lines scale with the crew posted there */
  out: Partial<Record<OutK, number>>;
  /** the job line its crew work in (null: no posts, e.g. the corridor) */
  skill: Skill | null;
  /** power bars it draws at level 1, 2, 3 (it runs slower on fewer) */
  draw: [number, number, number];
  /** crew posts at level 1, 2, 3 */
  posts: [number, number, number];
  /** module bays at level 1, 2, 3 */
  bays: [number, number, number];
  /** the upgrade to level 2 and to level 3 */
  up: [Cost, Cost];
  /** the research feature that also gates the level 2 upgrade when a settlement exists (src/research/unlocks.ts) */
  feat?: string;
  /** how fast its condition wears (% a minute at 1x) */
  wear: number;
  /** the room functions it unlocks (the old room keys) */
  fn?: string;
}
const C = (parts = 0, data = 0, food = 0): Cost => ({ ...(parts ? { parts } : {}), ...(data ? { data } : {}), ...(food ? { food } : {}) });
export const SEC: Record<SecId, SecDef> = {
  lab: {
    id: 'lab', name: 'RESEARCH LAB', short: 'LAB', order: 0, role: 'Data, oxygen from the algae tanks, parts from the bench printer.', opens: 'Where UNIT 07 woke up.',
    repair: { cost: C(), work: 0, power: 0, needs: [] }, salvage: 0,
    out: { data: 8, parts: 11, o2: 3 }, skill: 'sci', draw: [2, 3, 4], posts: [3, 4, 5], bays: [1, 2, 3], up: [C(70, 40), C(160, 110)], feat: 'ship:lab', wear: 0.5, fn: 'study',
  },
  corridor: {
    id: 'corridor', name: 'SPINE CORRIDOR', short: 'SPINE', order: 1, role: 'The walkway every deck opens onto. Nobody leaves the lab until it is clear.', opens: 'Lets the crew move between decks.',
    repair: { cost: C(15), work: 14, power: 1, needs: ['lab'] }, salvage: 0,
    out: {}, skill: null, draw: [1, 1, 1], posts: [0, 0, 0], bays: [0, 0, 0], up: [C(), C()], wear: 0.2,
  },
  core: {
    id: 'core', name: 'AI CORE', short: 'CORE', order: 2, role: 'UNIT 07\'s own core: saves the mission, runs data, holds the backup cells.', opens: 'SAVE, its backup cells (+2 power bars), data.',
    repair: { cost: C(25, 8), work: 18, power: 0, needs: ['corridor'] }, salvage: 16,
    out: { data: 4, power: 2 }, skill: 'sci', draw: [1, 1, 2], posts: [1, 2, 2], bays: [1, 2, 2], up: [C(60, 50), C(140, 120)], wear: 0.3, fn: 'core',
  },
  engineering: {
    id: 'engineering', name: 'ENGINEERING', short: 'ENG', order: 3, role: 'The fusion reactor and life support. Power for every deck.', opens: 'Restarts the reactor: +8 power bars, oxygen.',
    repair: { cost: C(40, 18), work: 26, power: 0, needs: ['corridor'] }, salvage: 20,
    out: { power: 8, o2: 4 }, skill: 'eng', draw: [0, 0, 0], posts: [2, 3, 3], bays: [1, 2, 3], up: [C(90, 50), C(200, 120)], feat: 'ship:engineering', wear: 0.7, fn: 'power',
  },
  bridge: {
    id: 'bridge', name: 'BRIDGE', short: 'BRG', order: 4, role: 'Command deck: the main monitor, the program\'s orders, the sensors.', opens: 'Frees Captain Quintero and Sparrow. The MONITOR.',
    repair: { cost: C(55, 30), work: 28, power: 2, needs: ['engineering'] }, salvage: 18,
    out: { data: 5, morale: 0.4 }, skill: 'pilot', draw: [2, 3, 3], posts: [2, 3, 4], bays: [1, 2, 3], up: [C(110, 70), C(220, 150)], feat: 'ship:bridge', wear: 0.3, fn: 'monitor',
  },
  workshop: {
    id: 'workshop', name: 'WORKSHOP + HANGAR', short: 'HGR', order: 5, role: 'The fabricator and the pod cradle. Parts, and the drop to the planet.', opens: 'Frees Tupaq and Ivalu, the drop team. Builds the pod.',
    repair: { cost: C(70, 30), work: 30, power: 2, needs: ['bridge'] }, salvage: 22,
    out: { parts: 12 }, skill: 'eng', draw: [2, 3, 4], posts: [2, 3, 4], bays: [1, 2, 3], up: [C(120, 60), C(240, 140)], feat: 'ship:hangar', wear: 0.6, fn: 'pods',
  },
  medbay: {
    id: 'medbay', name: 'MEDBAY', short: 'MED', order: 6, role: 'Triage and care: lifts morale, treats the teammates below.', opens: 'Frees Dr. Baptiste. Morale.',
    repair: { cost: C(60, 40), work: 26, power: 1, needs: ['corridor'] }, salvage: 14,
    out: { morale: 0.8, data: 1 }, skill: 'med', draw: [1, 2, 2], posts: [1, 2, 3], bays: [1, 2, 3], up: [C(100, 70), C(200, 140)], feat: 'ship:medbay', wear: 0.3, fn: 'heal',
  },
  quarters: {
    id: 'quarters', name: 'LIVING QUARTERS', short: 'QTR', order: 7, role: 'Bunks for the eight. Rest is morale.', opens: 'Real beds: morale.',
    repair: { cost: C(55, 10), work: 22, power: 1, needs: ['corridor'] }, salvage: 14,
    out: { morale: 1.4 }, skill: null, draw: [1, 1, 2], posts: [0, 0, 0], bays: [1, 2, 3], up: [C(80, 30), C(170, 80)], feat: 'ship:quarters', wear: 0.2, fn: 'crew',
  },
  mess: {
    id: 'mess', name: 'MESS + GALLEY', short: 'MESS', order: 8, role: 'The galley cooks rations; the long table lifts morale.', opens: 'Frees Bené, the cook. Food.',
    repair: { cost: C(65, 20), work: 24, power: 2, needs: ['corridor'] }, salvage: 16,
    out: { food: 6, morale: 0.5 }, skill: 'cook', draw: [2, 2, 3], posts: [1, 2, 3], bays: [1, 2, 3], up: [C(100, 40), C(210, 100)], feat: 'ship:mess', wear: 0.4, fn: 'crew',
  },
  cargo: {
    id: 'cargo', name: 'CARGO HOLD', short: 'CGO', order: 9, role: 'Stores and spares: more room for everything, supply drops.', opens: 'Doubles the stores. Supply drops.',
    repair: { cost: C(90, 45), work: 30, power: 1, needs: ['corridor'] }, salvage: 26,
    out: { parts: 3 }, skill: 'eng', draw: [1, 1, 2], posts: [1, 2, 2], bays: [1, 2, 3], up: [C(120, 60), C(240, 140)], feat: 'ship:cargo', wear: 0.3, fn: 'supply',
  },
};
/** the level multiplier on output */
export const LEVEL_K = [1, 1.6, 2.4];
/** power from the reactor by engineering level (replaces its out.power) */
export const REACTOR = [8, 12, 17];

// ------------------------------------------------------------------ modules (built into a room's bays)
export type ModId =
  | 'algae' | 'sequencer' | 'printer' | 'capacitor' | 'scrubber' | 'coolant' | 'sensor' | 'comms' | 'navcom'
  | 'fabricator' | 'welder' | 'autodoc' | 'bioscan' | 'bunkpods' | 'recscreen' | 'hydro' | 'oven' | 'coffee'
  | 'racks' | 'loader' | 'cooling' | 'backup';
export interface ModDef {
  id: ModId; name: string; icon: string; desc: string; cost: Cost;
  /** flat output added per minute (on the room's power and condition) */
  add?: Partial<Record<OutK, number>>;
  /** multiplier on the room's whole output */
  mul?: number;
  /** wear multiplier (coolant) */
  wear?: number;
  /** repair / response speed in this room */
  repair?: number;
  /** storage added */
  cap?: Partial<Record<ResK, number>>;
  /** extra bars it draws */
  draw?: number;
  /** the panel colour of its unit in the room (a lit status window) */
  col: number;
}
export const MOD: Record<ModId, ModDef> = {
  algae: { id: 'algae', name: 'ALGAE TANK', icon: 'bubbles', desc: 'A second bank of algae columns.', cost: C(30, 10), add: { o2: 2 }, draw: 0, col: 0x5ad07a },
  sequencer: { id: 'sequencer', name: 'SEQUENCER', icon: 'helix', desc: 'Reads samples overnight.', cost: C(40, 25), add: { data: 4 }, draw: 1, col: 0x6ab8f0 },
  printer: { id: 'printer', name: 'BENCH PRINTER', icon: 'factory', desc: 'Prints brackets, gaskets and fasteners.', cost: C(35, 15), add: { parts: 5 }, draw: 1, col: 0xf0b050 },
  capacitor: { id: 'capacitor', name: 'CAPACITOR BANK', icon: 'capacitor', desc: 'Stores the reactor\'s peaks.', cost: C(60, 30), add: { power: 2 }, col: 0xf0d050 },
  scrubber: { id: 'scrubber', name: 'CO2 SCRUBBER', icon: 'steam', desc: 'Pulls carbon out of the air loop.', cost: C(45, 20), add: { o2: 3 }, draw: 1, col: 0x8ad8e8 },
  coolant: { id: 'coolant', name: 'COOLANT LOOP', icon: 'drop', desc: 'Keeps the reactor cool: wears half as fast.', cost: C(50, 25), wear: 0.5, mul: 1.1, col: 0x4a90e0 },
  sensor: { id: 'sensor', name: 'SENSOR ARRAY', icon: 'dish', desc: 'Long-range sensors: survey data.', cost: C(50, 30), add: { data: 4 }, draw: 1, col: 0x6ad0d0 },
  comms: { id: 'comms', name: 'COMMS RELAY', icon: 'telescope', desc: 'A clear line home: the crew hears from family.', cost: C(45, 25), add: { morale: 0.6 }, draw: 1, col: 0xd0a0f0 },
  navcom: { id: 'navcom', name: 'NAV COMPUTER', icon: 'chip', desc: 'Plots everything faster: +15% from the bridge.', cost: C(60, 45), mul: 1.15, draw: 1, col: 0x80f0b0 },
  fabricator: { id: 'fabricator', name: 'FABRICATOR', icon: 'gear', desc: 'A second fabricator line.', cost: C(70, 30), add: { parts: 7 }, draw: 1, col: 0xf09040 },
  welder: { id: 'welder', name: 'WELDING RIG', icon: 'flame', desc: 'Every repair on the ship goes 30% faster.', cost: C(55, 20), repair: 0.3, col: 0xff7040 },
  autodoc: { id: 'autodoc', name: 'AUTODOC', icon: 'medkit', desc: 'Treats bumps and burns: morale.', cost: C(60, 40), add: { morale: 0.6 }, draw: 1, col: 0xf07a7a },
  bioscan: { id: 'bioscan', name: 'BIO-SCANNER', icon: 'scanner', desc: 'Scans the crew and the samples.', cost: C(45, 30), add: { data: 3 }, draw: 1, col: 0x7ae0c0 },
  bunkpods: { id: 'bunkpods', name: 'BUNK PODS', icon: 'bunk', desc: 'Privacy curtains, reading lamps: better sleep.', cost: C(40, 5), add: { morale: 0.6 }, col: 0xf0d0a0 },
  recscreen: { id: 'recscreen', name: 'REC SCREEN', icon: 'film', desc: 'Film nights.', cost: C(45, 15), add: { morale: 0.8 }, draw: 1, col: 0xa0b0f0 },
  hydro: { id: 'hydro', name: 'HYDRO RACK', icon: 'sprout', desc: 'Greens under lamps: food and a little air.', cost: C(50, 25), add: { food: 3, o2: 1 }, draw: 1, col: 0x8ae070 },
  oven: { id: 'oven', name: 'GALLEY OVEN', icon: 'furnace', desc: 'Bread. Real bread: +25% from the galley.', cost: C(50, 10), mul: 1.25, draw: 1, col: 0xf0a040 },
  coffee: { id: 'coffee', name: 'ESPRESSO RIG', icon: 'meal', desc: 'The good coffee: morale.', cost: C(30, 5), add: { morale: 0.5 }, col: 0xc08050 },
  racks: { id: 'racks', name: 'STORAGE RACKS', icon: 'crate', desc: 'More shelf: +120 parts, +80 food stored.', cost: C(60, 10), cap: { parts: 120, food: 80, data: 60 }, col: 0xc8b890 },
  loader: { id: 'loader', name: 'CARGO LOADER', icon: 'claw', desc: 'Sorts the scrap: parts.', cost: C(55, 20), add: { parts: 4 }, draw: 1, col: 0xe0c040 },
  cooling: { id: 'cooling', name: 'CORE COOLING', icon: 'drop', desc: 'The core runs faster cold: +40% data.', cost: C(45, 30), mul: 1.4, draw: 1, col: 0x60c0ff },
  backup: { id: 'backup', name: 'BACKUP CELLS', icon: 'battery', desc: 'More reserve cells: +2 power bars.', cost: C(50, 20), add: { power: 2 }, col: 0xa0f060 },
};
/** which modules each room can take */
export const BAY_MODS: Record<SecId, ModId[]> = {
  lab: ['algae', 'sequencer', 'printer', 'hydro'],
  corridor: [],
  core: ['cooling', 'backup', 'sequencer'],
  engineering: ['capacitor', 'scrubber', 'coolant'],
  bridge: ['sensor', 'comms', 'navcom'],
  workshop: ['fabricator', 'welder', 'printer'],
  medbay: ['autodoc', 'bioscan'],
  quarters: ['bunkpods', 'recscreen', 'comms'],
  mess: ['hydro', 'oven', 'coffee'],
  cargo: ['racks', 'loader'],
};

// ------------------------------------------------------------------ alerts (events the player answers)
export type AlertK = 'fire' | 'breach' | 'fault' | 'o2' | 'food' | 'power' | 'morale';
export interface AlertDef { name: string; icon: string; desc: string; fix?: Cost; work?: number; act: string }
export const ALERT: Record<AlertK, AlertDef> = {
  fire: { name: 'FIRE', icon: 'flame', desc: 'Fire on the deck: the room is out and burning its condition away.', work: 10, act: 'EXTINGUISH' },
  breach: { name: 'HULL BREACH', icon: 'danger', desc: 'Micrometeorite: air is venting through the hull.', fix: C(10), work: 12, act: 'PATCH' },
  fault: { name: 'SYSTEM FAULT', icon: 'gauge', desc: 'A fault: the room runs at half until it is fixed.', fix: C(12), work: 10, act: 'FIX' },
  o2: { name: 'LOW OXYGEN', icon: 'o2', desc: 'The air reserve is low. Free fewer crew, open ENGINEERING, add algae or scrubbers.', act: '' },
  food: { name: 'LOW RATIONS', icon: 'meal', desc: 'The stores are nearly empty. Open the MESS and post a cook.', act: '' },
  power: { name: 'POWER SHORT', icon: 'battery', desc: 'Rooms draw more bars than there are: everything runs slower. Cut a room\'s bars or restart the reactor.', act: '' },
  morale: { name: 'LOW MORALE', icon: 'heart', desc: 'The crew is struggling: every room is slower. Quarters, the mess and the medbay help.', act: '' },
};
