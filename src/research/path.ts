// THE PATH (V9 1, "One progression path"). One ordered list of nodes replaces the v7 unlock graph, the research
// queue, the knowledge kinds, mastery, the Upgrader blueprints, the dock locks, logistics/unlocks' skill gate and the
// game/skills.ts tree. Each node's gate is exactly one of:
//   a LESSON STEP   a milestone the colony reaches by doing (10 plates by hand, the first shed, the first capture ...)
//   a CI TIER       the Colony Index (CI) reaching 1..5 (10 / 25 / 45 / 70 / 100 points)
//   RP + a CI TIER  Research Points from the Research Desk, spent on the PATH board once the tier is reached
// The V9 table (V9.md section 1) is data here: ROWS, in time order, each with its trigger, its unlocks (at most 3,
// one node each: a picture and at most 12 words in Teo's voice, the cards of "Teo's notes") and its world change.
//
// Feature ids a node grants (path.has(id), and through the compat objects game.unlocks.has / game.research.unlocked):
//   <building kind>             a build-menu machine ('smelter', 'burner_drill' ...; KIND_ALIAS maps kinds onto them)
//   hand:<recipe> hand:forge    the pod fabricator's hand recipes (colony/fabricator.ts setGate)
//   room room:<mat|type|merge>  the ROOM tool, a shell material, a room type, L/T merges
//   opening:<door|window>       room openings
//   dock:<build|beasts|lab|path|troops>  the dock slots
//   item:<id>                   an item the colony may now make (neural_tab, cortex_chip ...)
//   cy:<part>                   a cyber part the Implant Fab may make (life/cyber/catalog.ts)
//   job:<id>  splice:<n>  sys:<id>  verb:<id>  capture:<large>  lab:<id>  battery:<n>
// Colony Index: +5 the first room of each type, +3 per working beast, +5 per new lineage, +1 per 100 machine-made items.
// RP: the Research Desk eats tissue samples (20 RP for a species it has not seen, else 2) and survey notes (5).
//
//   const p = new Path(game)        game.unlocks / game.path (research/index.ts installs it)
//   p.has(f) p.covers(f) p.owns(id) p.state(id) p.reqs(id) p.why(id) p.unlock(id) p.nodeFor(f) p.lockLine(f)
//   p.step(key, n?)                 count a lesson step ('plates', 'shed', 'capture' ...); a full step opens its row
//                                   in the table's order (a trigger met early is banked: p.waiting(i), p.gap seconds)
//   p.done(key)                     the step is complete
//   p.addCI(n, why) p.ci p.tier     Colony Index points and tier (0..5)
//   p.addRP(n, why) p.rp            Research Points
//   p.rowReached(i)  p.expect(i)    a table row's trigger is met; the feature set the table says is open after row i
//   p.on('unlock' | 'change' | 'step' | 'ci' | 'tier' | 'rp' | 'row', fn)
// Game events: 'unlock' { id, node, grants }, 'dock-unlock' { slot }, 'path-row' { row }, 'world-change' { id, row },
// 'ci' { n, total, why }, 'ci-tier' { tier }, 'rp' { n, total, why }.
import type { Game } from '../game/game';
import { anyG, gtime } from './util';

// ------------------------------------------------------------------------------------------------ the table
export type StepKey =
  | 'landing' | 'plates' | 'shed' | 'machine_plate' | 'capture' | 'hauls' | 'teo_dies' | 'second_species'
  | 'dungbull' | 'n2_machine' | 'fourhand';
/** how many hits complete a step */
export const STEP_NEED: Record<StepKey, number> = {
  landing: 1, plates: 10, shed: 1, machine_plate: 1, capture: 1, hauls: 1, teo_dies: 1, second_species: 1,
  dungbull: 1, n2_machine: 1, fourhand: 1,
};
export const STEP_TEXT: Record<StepKey, string> = {
  landing: 'Landing', plates: '10 plates by hand', shed: 'First shed', machine_plate: 'First machine plate', capture: 'First capture',
  hauls: 'The beast hauls', teo_dies: 'Teo dies', second_species: '2nd species', dungbull: 'First Dungbull',
  n2_machine: 'An N2 beast runs a machine', fourhand: 'First Fourhand',
};
export interface Row {
  /** the table's time (m:ss) and minutes */
  t: string; min: number;
  trigger: string;
  gate: { step: StepKey } | { ci: number };
  /** the node ids it unlocks (at most 3) */
  unlocks: string[];
  /** the world-change hooks it fires (research/world.ts and the story act on them) */
  world: string[];
}
/** V9.md section 1, row by row */
export const ROWS: Row[] = [
  { t: '0:00', min: 0, trigger: 'Landing', gate: { step: 'landing' }, unlocks: ['verbs', 'salvage', 'campfire_forge'], world: ['wreck-smoke', 'teo-tent'] },
  { t: '0:04', min: 4, trigger: '10 plates by hand', gate: { step: 'plates' }, unlocks: ['room_tool', 'door', 'field_bench'], world: [] },
  { t: '0:08', min: 8, trigger: 'First shed', gate: { step: 'shed' }, unlocks: ['burner_drill', 'smelter', 'belt'], world: ['chimney-smoke'] },
  { t: '0:12', min: 12, trigger: 'First machine plate', gate: { step: 'machine_plate' }, unlocks: ['cage_trap', 'pen'], world: ['stiltwool-herd'] },
  { t: '0:16', min: 16, trigger: 'First capture', gate: { step: 'capture' }, unlocks: ['neural_tab', 'implant_table'], world: ['teo-coughs', 'mossback-herd'] },
  { t: '0:20', min: 20, trigger: 'The beast hauls', gate: { step: 'hauls' }, unlocks: [], world: ['storm'] },
  { t: '0:24', min: 24, trigger: 'Teo dies', gate: { step: 'teo_dies' }, unlocks: ['rogue_meter', 'memorial', 'colony_index'], world: ['grave', 'sky-clears'] },
  { t: '0:28', min: 28, trigger: '2nd species (Mossback)', gate: { step: 'second_species' }, unlocks: ['sampler_sequencer', 'splice_rig', 'breeding_pen'], world: [] },
  { t: '0:35', min: 35, trigger: 'CI 1', gate: { ci: 1 }, unlocks: ['constructor', 'brick_kiln', 'window'], world: ['memorial-poster'] },
  { t: '0:45', min: 45, trigger: 'CI 2', gate: { ci: 2 }, unlocks: ['foundry', 'assembler', 'composter', 'feed_mixer', 'field_zone'], world: ['fields-green'] },
  { t: '0:55', min: 55, trigger: 'First Dungbull', gate: { step: 'dungbull' }, unlocks: ['barn'], world: [] },
  { t: '1:05', min: 65, trigger: 'CI 3', gate: { ci: 3 }, unlocks: ['research_desk', 'refinery', 'cortex_chip', 'gripper_arm'], world: ['power-poles'] },
  { t: '1:20', min: 80, trigger: 'N2 beast runs a machine', gate: { step: 'n2_machine' }, unlocks: ['clinic', 'splice_slot3', 'cargo_frame'], world: [] },
  { t: '1:35', min: 95, trigger: 'CI 4', gate: { ci: 4 }, unlocks: ['implant_fab', 'sheet_iron'], world: ['survey-beacon'] },
  { t: '1:50', min: 110, trigger: 'First Fourhand', gate: { step: 'fourhand' }, unlocks: ['guard_job', 'armour_plating'], world: ['predators-ridge', 'first-raid'] },
  { t: '2:00', min: 120, trigger: 'CI 5', gate: { ci: 5 }, unlocks: ['cortex_lattice', 'splice_slot4', 'concrete'], world: ['weather-mast'] },
];
/** Colony Index points to reach tier 1..5 */
export const CI_TIERS = [10, 25, 45, 70, 100];
/** game seconds a row whose trigger was met early (banked) waits after the row above it opens: the table's rows come
 *  one at a time (V9 1: one new idea at a time), their reveals and cards never pile up */
export const ROW_GAP = 120;
/** no row opens before this share of its table time (counted from the landing): a quick hand meets a trigger early and
 *  the row waits, its node card already showing as the teaser, so a lesson has time to land before the next one */
export const ROW_EARLY = 0.85;
const rowKey = (i: number) => { const g = ROWS[i].gate; return 'step' in g ? 'step:' + g.step : 'ci:' + g.ci; };
/** the one visible change each CI tier makes (the CI rows' world column; tier 4's table cell is empty, so the survey
 *  beacon on the ridge marks it) */
export const CI_WORLD = ['', 'memorial-poster', 'fields-green', 'power-poles', 'survey-beacon', 'weather-mast'];
export const CI_POINTS = { room: 5, worker: 3, lineage: 5, perItems: 100 } as const;
/** the ranch's own Colony Index calls the herd poll already pays (addCI drops them) */
const RANCH_DUP = new Set(['a working beast', 'a new lineage']);
export const RP_GAIN = { newSpecies: 20, sample: 2, notes: 5 } as const;

// ------------------------------------------------------------------------------------------------ the nodes
export type Lane = 'lessons' | 'works' | 'rooms' | 'beasts' | 'lab' | 'cyber';
export const LANES: { id: Lane; name: string; icon: string; col: number }[] = [
  { id: 'lessons', name: "TEO'S LESSONS", icon: 'core', col: 0xe8b04a },
  { id: 'works', name: 'WORKS', icon: 'factory', col: 0xd89a5a },
  { id: 'rooms', name: 'ROOMS', icon: 'shield', col: 0xb8c0c8 },
  { id: 'beasts', name: 'BEASTS', icon: 'socket', col: 0x8de08a },
  { id: 'lab', name: 'LAB', icon: 'dna', col: 0x7fd0e8 },
  { id: 'cyber', name: 'CYBERWARE', icon: 'gear', col: 0xe07a6a },
];
export interface Card {
  /** the picture: 'b:<kind>' a building, 'i:<item>' an item, or a node model key (research/ui/nodeModels.ts) */
  pic: string;
  /** at most 12 words, in Teo's voice */
  words: string;
}
export interface PathNode {
  id: string; name: string;
  /** the table row it belongs to (-1: an RP node, bought on the board) */
  row: number;
  gate: { step?: StepKey; ci?: number; rp?: number };
  grants: string[];
  card: Card;
  /** the board: lane (row band), column (time), sub-row */
  lane: Lane; col: number; sub?: number;
  /** the 3D model key and flat icon the board shows */
  model: string; icon: string;
  /** an RP node's other nodes first */
  needs: string[];
}
const T = (row: number, id: string, name: string, lane: Lane, grants: string[], card: Card, model: string, icon: string, sub = 0): PathNode => {
  const r = ROWS[row].gate;
  return { id, name, row, gate: 'step' in r ? { step: r.step } : { ci: r.ci }, grants, card, lane, col: row, sub, model, icon, needs: [] };
};
const R = (id: string, name: string, lane: Lane, ci: number, rp: number, grants: string[], card: Card, model: string, icon: string, needs: string[] = [], sub = 0): PathNode =>
  ({ id, name, row: -1, gate: { ci, rp }, grants, card, lane, col: ROWS.findIndex((x) => 'ci' in x.gate && x.gate.ci === ci) + 0.5, sub, model, icon, needs });

export const NODES: PathNode[] = [
  // 0:00 landing
  T(0, 'verbs', 'Mine, Carry', 'lessons', ['verb:mine', 'verb:carry', 'dock:path'], { pic: 'pod', words: 'Claw what you can reach. Bring it home to the hold.' }, 'pod', 'pick'),
  T(0, 'salvage', 'Salvage', 'lessons', ['verb:salvage'], { pic: 'i:iron_plate', words: 'That wreck is your first mine. Strip it plate by plate.' }, 'b:depot', 'wrench', 1),
  T(0, 'campfire_forge', 'Campfire Forge', 'works', ['campfire_forge', 'hand:forge', 'hand:iron_ingot', 'hand:copper_ingot', 'hand:charcoal', 'hand:iron_plate'], { pic: 'i:iron_ingot', words: 'Ore and a log on the fire. Hammer the ingot flat.' }, 'tool_bench', 'flame'),
  // 0:04 ten plates by hand
  T(1, 'room_tool', 'ROOM Tool', 'rooms', ['room', 'room:plank', 'dock:build', 'crate'], { pic: 'i:plank', words: 'Drag out four walls. Planks make a shed. Start small.' }, 'dock_build', 'factory'),
  T(1, 'door', 'Door', 'rooms', ['opening:door'], { pic: 'i:iron_rod', words: 'No door, no room. Just a box the rain gets into.' }, 'tool_bench', 'shield', 1),
  T(1, 'field_bench', 'Field Bench', 'works', ['field_bench', 'hand:bench', 'hand:iron_rod', 'hand:gear', 'hand:copper_wire', 'hand:screw', 'hand:planks'], { pic: 'i:gear', words: 'Rods, gears, wire, planks. Slow by hand, but yours.' }, 'tool_bench', 'gear'),
  // 0:08 the first shed
  T(2, 'burner_drill', 'Burner Drill', 'works', ['burner_drill'], { pic: 'b:burner_drill', words: 'Your burner engine drives a drill. Let it dig.' }, 'b:miner1', 'drill'),
  T(2, 'smelter', 'Smelter', 'works', ['smelter', 'pole'], { pic: 'b:smelter', words: 'A real furnace. Ingots without burning your arms off.' }, 'b:smelter', 'furnace', 1),
  T(2, 'belt', 'Belt', 'works', ['belt'], { pic: 'b:belt1', words: 'Lay a belt and stop carrying everything yourself.' }, 'b:belt1', 'belt', 2),
  // 0:12 the first machine plate
  T(3, 'cage_trap', 'Cage Trap', 'beasts', ['cage_trap', 'hand:fodder'], { pic: 'b:cage_trap', words: 'Press leaves into fodder. Bait it. Wait. Do not chase them.' }, 'b:pen', 'socket'),
  T(3, 'pen', 'Pen', 'rooms', ['room:pen', 'trough', 'straw_bed', 'hand:fibre'], { pic: 'b:trough', words: 'A trough and straw. A beast that eats will stay.' }, 'b:trough', 'sapling', 1),
  // 0:16 the first capture
  T(4, 'neural_tab', 'Neural Tab', 'lab', ['item:neural_tab', 'hand:neural_tab', 'dock:beasts'], { pic: 'i:neural_tab', words: 'Wire and plate on the brain stem. One job, no more.' }, 'tool_sampler', 'vial'),
  T(4, 'implant_table', 'Implant Table', 'lab', ['implant_table'], { pic: 'b:implant_table', words: 'Strap it down gently. It wakes up a worker.' }, 'station', 'cross', 1),
  // 0:24 Teo dies
  T(6, 'rogue_meter', 'Rogue Meter', 'beasts', ['sys:rogue_meter'], { pic: 'dock_lab', words: 'Hungry, tired, cramped: they turn. Watch the needle.' }, 'dock_lab', 'gauge'),
  T(6, 'memorial', 'Memorial', 'rooms', ['room:memorial', 'grave'], { pic: 'grave', words: 'Put me somewhere I can see the pens.' }, 'crystal', 'photo', 1),
  T(6, 'colony_index', 'Colony Index', 'lessons', ['sys:colony_index'], { pic: 'dish', words: 'Every room, every worker counts. The colony grows from it.' }, 'dish', 'nodes'),
  // 0:28 the second species
  T(7, 'sampler_sequencer', 'Sampler + Sequencer', 'lab', ['sampler', 'sequencer', 'dock:lab', 'hand:reagent', 'hand:sand'], { pic: 'b:sequencer', words: 'Snip a little tissue. Read what makes it work.' }, 'tool_sampler', 'flask'),
  T(7, 'splice_rig', 'Splice Rig', 'lab', ['splice_rig', 'splice:2'], { pic: 'b:splice_rig', words: 'Two slots. Give a calf its mother\'s back, father\'s gut.' }, 'dock_lab', 'dna', 1),
  T(7, 'breeding_pen', 'Breeding Pen', 'rooms', ['room:breeding_pen', 'nest'], { pic: 'b:nest', words: 'A nest, a full trough, two beds. They do the rest.' }, 'room_nest', 'sapling', 2),
  // 0:35 CI 1
  T(8, 'constructor', 'Constructor', 'works', ['constructor'], { pic: 'b:constructor', words: 'Plates, rods, screws, wire. A press that never tires.' }, 'b:constructor', 'factory'),
  T(8, 'brick_kiln', 'Brick + Kiln', 'rooms', ['kiln', 'room:brick', 'item:brick', 'excavator'], { pic: 'b:kiln', words: 'Clay in the kiln. Brick walls keep the cold out.' }, 'b:kiln', 'furnace', 1),
  T(8, 'window', 'Window', 'rooms', ['opening:window'], { pic: 'i:glass', words: 'Light in a room makes a happier beast.' }, 'st_lamp', 'lens', 2),
  // 0:45 CI 2
  T(9, 'foundry', 'Foundry', 'works', ['foundry', 'item:steel_ingot', 'boiler', 'steamgen', 'pump'], { pic: 'b:foundry', words: 'Steel from ore and coal. A boiler for more power.' }, 'b:foundry', 'furnace'),
  T(9, 'assembler', 'Assembler', 'works', ['assembler', 'miner2', 'sys:blueprint'], { pic: 'b:assembler', words: 'Two parts in, one better part out.' }, 'b:assembler', 'gear', 1),
  T(9, 'composter', 'Composter', 'beasts', ['composter', 'item:fertilizer'], { pic: 'b:composter', words: 'Dung and stalks rot into fertilizer. Nothing wasted.' }, 'b:spreader', 'sprout', 2),
  // (the Field and the Feed Mixer with CI 2, before the Dungbull: the leaves in the pod's reach ran out at 1:25 and
  // the herd starved waiting on them)
  T(9, 'feed_mixer', 'Feed Mixer', 'beasts', ['feed_mixer', 'item:fodder'], { pic: 'b:feed_mixer', words: 'Grass and grain mixed right. A herd eats a lot.' }, 'b:feedvat', 'sapling', 3),
  T(9, 'field_zone', 'Field', 'beasts', ['field', 'item:grass', 'planter'], { pic: 'i:grass', words: 'Fertilize a field and the grass comes back thicker.' }, 'b:planter', 'sprout', 4),
  // 0:55 the first Dungbull
  T(10, 'barn', 'Barn', 'rooms', ['room:barn', 'lamp'], { pic: 'b:floodlight', words: 'A pen with a window, a lamp and a bed each.' }, 'room_barn', 'shield', 1),
  // 1:05 CI 3
  T(11, 'research_desk', 'Research Desk', 'lab', ['research_desk', 'shelf', 'room:research_room', 'sys:rp'], { pic: 'b:research_desk', words: 'A desk and a shelf of samples. Read them, learn more.' }, 'station', 'lens'),
  T(11, 'refinery', 'Refinery', 'works', ['refinery', 'item:plastic', 'item:rubber', 'belt2', 'lift'], { pic: 'b:refinery', words: 'Oil and water into plastic and rubber.' }, 'b:refinery', 'drop', 1),
  T(11, 'cortex_chip', 'Cortex Chip (N2)', 'lab', ['item:cortex_chip'], { pic: 'i:cortex_chip', words: 'Two jobs, machines, a fight. A smarter beast.' }, 'logic', 'nodes', 2),
  // (the Gripper Arm with CI 3: the Fourhand's two hands, before the 1:50 row)
  T(11, 'gripper_arm', 'Gripper Arm', 'cyber', ['cy:cy_gripper'], { pic: 'cy_gripper', words: 'Two more hands on a Fourhand. Twice the work.' }, 'arm_grapple', 'claw', 1),
  // 1:20 an N2 beast runs a machine
  T(12, 'clinic', 'Clinic', 'rooms', ['room:clinic'], { pic: 'b:implant_table', words: 'A clean floor and a lamp. Implants heal faster here.' }, 'station', 'cross'),
  T(12, 'splice_slot3', 'Third Splice Slot', 'lab', ['splice:3'], { pic: 'dock_lab', words: 'Three grafts on one calf. Read the odds first.' }, 'dock_lab', 'dna', 1),
  T(12, 'cargo_frame', 'Cargo Frame', 'cyber', ['cy:cy_cargo'], { pic: 'cy_cargo', words: 'A frame on a long back. Thirty loads at a trot.' }, 'arm_grapple', 'crate', 2),
  // 1:35 CI 4
  T(13, 'implant_fab', 'Manufacturer + Implant Fab', 'works', ['manufacturer', 'implant_fab', 'belt3', 'miner3'], { pic: 'b:manufacturer', words: 'Servos, control units, implants. The big shop.' }, 'b:manufacturer', 'factory'),
  T(13, 'sheet_iron', 'Sheet-Iron Walls', 'rooms', ['room:sheet_iron'], { pic: 'i:iron_plate', words: 'Corrugated iron on rails. Cold, but it holds.' }, 'pod_plating', 'shield', 2),
  // 1:50 the first Fourhand
  T(14, 'guard_job', 'Guard Job', 'beasts', ['job:guard', 'dock:troops', 'turret'], { pic: 'dock_troops', words: 'Something on the ridge is watching. Post a guard.' }, 'dock_troops', 'arms'),
  T(14, 'armour_plating', 'Armour Plating', 'cyber', ['cy:cy_plating'], { pic: 'cy_plating', words: 'Bolt plate over the shoulders. Guards come home.' }, 'pod_plating', 'shield', 1),
  // 2:00 CI 5
  T(15, 'cortex_lattice', 'Cortex Lattice (N3)', 'lab', ['item:cortex_lattice'], { pic: 'i:cortex_lattice', words: 'Three jobs, production lines, squads. Mind the load.' }, 'logic', 'nodes'),
  T(15, 'splice_slot4', 'Fourth Splice Slot', 'lab', ['splice:4'], { pic: 'dock_lab', words: 'Four grafts. Build the beast the work needs.' }, 'dock_lab', 'dna', 1),
  T(15, 'concrete', 'Concrete', 'rooms', ['room:concrete', 'item:concrete'], { pic: 'i:concrete', words: 'Soil and carbon in the kiln. Walls that stay.' }, 'b:wall', 'shield', 2),

  // ---------------------------------------------------------------- RP nodes: bought on the board once the tier is in
  R('drone_cells', 'Drone Cells', 'works', 1, 25, ['battery:1'], { pic: 'drone_scout', words: 'Better cells. The drones fly two more minutes.' }, 'drone_scout', 'battery'),
  R('room_merge', 'L and T Rooms', 'rooms', 2, 30, ['room:merge'], { pic: 'dock_build', words: 'Join two rooms into an L or a T.' }, 'dock_build', 'factory', [], 1),
  R('sedative_dart', 'Sedative Dart', 'beasts', 2, 40, ['item:sedative_dart', 'capture:large'], { pic: 'tool_sampler', words: 'The big ones need a dart before the cage.' }, 'tool_sampler', 'vial', [], 1),
  R('clean_bench', 'Clean Bench', 'lab', 2, 40, ['splice:+10'], { pic: 'dock_lab', words: 'Wipe everything twice. Splices take ten percent more.' }, 'dock_lab', 'flask', [], 2),
  R('posters', 'Colony Posters', 'rooms', 3, 15, ['posters', 'loom', 'item:paper'], { pic: 'b:poster_teo_barrera_he_taught_us', words: 'Rag paper, char ink. Put the lessons up on the walls.' }, 'b:loom', 'photo', [], 3),
  R('carrier_test', 'Carrier Test', 'lab', 3, 60, ['lab:carrier_test'], { pic: 'tool_sampler', words: 'Read the hidden half of a genome before you breed.' }, 'tool_sampler', 'dna', ['clean_bench']),
  R('drone_cells2', 'Long-Range Cells', 'works', 3, 60, ['battery:2'], { pic: 'drone_hauler', words: 'Two more minutes again. Mine the far seams.' }, 'drone_hauler', 'battery', ['drone_cells'], 1),
  R('cy_digclaw', 'Digging Claws', 'cyber', 4, 40, ['cy:cy_digclaw'], { pic: 'cy_digclaw', words: 'Steel claws on a Scaleback. It digs ore all day.' }, 'arm_drill', 'pick'),
  R('cy_visor', 'Survey Visor', 'cyber', 4, 40, ['cy:cy_visor'], { pic: 'cy_visor', words: 'A visor for a scout. It sees the ridge first.' }, 'st_sensor', 'lens', [], 1),
  R('cy_hopper', 'Seed Hopper', 'cyber', 4, 40, ['cy:cy_hopper'], { pic: 'cy_hopper', words: 'A hopper on the back. It sows as it walks.' }, 'tool_seeder', 'sprout', [], 2),
  R('lab_bench2', 'Gene Lab Benches', 'lab', 4, 80, ['splice:+20'], { pic: 'dock_lab', words: 'Proper benches. Another ten percent on every splice.' }, 'dock_lab', 'flask', ['clean_bench'], 1),
  R('cy_hydfore', 'Hydraulic Forelegs', 'cyber', 5, 50, ['cy:cy_hydfore'], { pic: 'cy_hydfore', words: 'Rams in the forelegs. It lifts what it could not.' }, 'arm_socket', 'gear'),
  R('cy_hydhind', 'Hydraulic Hind Legs', 'cyber', 5, 50, ['cy:cy_hydhind'], { pic: 'cy_hydhind', words: 'Rams in the haunches. Faster with a load.' }, 'arm_socket', 'gear', ['cy_hydfore'], 1),
  R('cy_power', 'Fuel-Cell Pack', 'cyber', 5, 60, ['cy:cy_power'], { pic: 'cy_power', words: 'A pack that feeds the parts. More fit on one beast.' }, 'pod_capacitor', 'battery', [], 2),
  R('cy_collar', 'Control Collar', 'cyber', 5, 60, ['cy:cy_collar'], { pic: 'cy_collar', words: 'A collar that steadies the mind under load.' }, 'st_sensor', 'socket', [], 3),
  R('cy_saw', 'Saw Arm', 'cyber', 5, 60, ['cy:cy_saw'], { pic: 'cy_saw', words: 'A saw on the shoulder. It fells and bucks timber.' }, 'arm_grapple', 'log', [], 4),
  R('cy_drill', 'Drill Arm', 'cyber', 5, 70, ['cy:cy_drill'], { pic: 'cy_drill', words: 'A rock drill where the horn was. Hard seams now.' }, 'arm_drill', 'drill', ['cy_digclaw'], 5),
  R('cy_welder', 'Welder Arm', 'cyber', 5, 70, ['cy:cy_welder'], { pic: 'cy_welder', words: 'An arc on the arm. It mends walls and machines.' }, 'arm_welder', 'wrench', ['cy_saw'], 6),
  R('cy_sensor', 'Sensor Mast Head', 'cyber', 5, 80, ['cy:cy_sensor'], { pic: 'cy_sensor', words: 'A mast on the head. A guard that sees the dark.' }, 'st_sensor', 'lens', ['cy_visor'], 7),
  R('inhibitor', 'N3 Inhibitor', 'lab', 5, 80, ['item:inhibitor'], { pic: 'logic', words: 'An episode becomes a sulk. Costs four load.' }, 'logic', 'nodes', [], 2),
  R('mind_crown', 'Mind Crown (N4)', 'lab', 5, 150, ['item:mind_crown'], { pic: 'logic', words: 'One beast leads four. The last thing I sketched.' }, 'logic', 'nodes', ['inhibitor'], 3),
  R('splice_slot6', 'Six Splice Slots', 'lab', 5, 200, ['splice:6'], { pic: 'dock_lab', words: 'Six grafts. Whatever you can imagine, nearly.' }, 'dock_lab', 'dna', ['mind_crown'], 4),
  R('steel_walls', 'Steel Walls', 'rooms', 5, 120, ['room:steel'], { pic: 'i:steel_beam', words: 'Reinforced plate. The last walls you will need.' }, 'b:foundry', 'shield', [], 1),
  R('robot_works', 'Robot Foundry', 'works', 5, 250, ['robotfab', 'item:robots'], { pic: 'b:robotfab', words: 'Robots cost power forever. Beasts cost care.' }, 'b:robotfab', 'factory', ['mind_crown'], 1),
];
export const NODE: Record<string, PathNode> = Object.fromEntries(NODES.map((n) => [n.id, n]));
export const COLS = Math.ceil(Math.max(...NODES.map((n) => n.col))) + 1;
/** the dock slots, in dock order (V9: BUILD, BEASTS, LAB, PATH; TROOPS appears with the Guard job) */
export const DOCK_IDS = ['build', 'beasts', 'lab', 'path', 'troops'] as const;
export type DockId = typeof DOCK_IDS[number];

/** building kinds that are a path feature under another name (the v8 catalogue and R2's new machines) */
export const KIND_ALIAS: Record<string, string> = {
  miner1: 'burner_drill', drill: 'burner_drill', burner: 'burner_drill', belt1: 'belt', forge: 'campfire_forge', campfire: 'campfire_forge',
  bench_field: 'field_bench', fieldbench: 'field_bench', trap: 'cage_trap', bed: 'straw_bed', strawbed: 'straw_bed',
  research_station: 'research_desk', desk: 'research_desk', feedvat: 'feed_mixer', cropplot: 'field', field_zone: 'field',
  floodlight: 'lamp', implantfab: 'implant_fab', sampler_bench: 'sampler',
  // the ROOM tool's opening cards (logistics/catalog.ts): their grants; wall ports come with the ROOM tool
  door: 'opening:door', window: 'opening:window', wall_port: 'room',
};
/** the v8 skill tree's ids that older code still asks run.skills about (a building def's `skill`, the factory's
 *  placement check, the Build button, a worker's job), answered by the PATH feature that took their place
 *  (research/index.ts Skills.gate): Field Works was the catalogue itself, so it opens with the BUILD dock; hauling is
 *  an N1 job (the Neural Tab opens BEASTS), running a machine an N2 one (V9 2.5) */
export const SKILL_FEATURE: Record<string, string> = {
  works: 'dock:build', steam: 'foundry', chem: 'refinery', robotics: 'robotfab', haul: 'dock:beasts', operate: 'item:cortex_chip',
  // the rest of the v8 tree: each gate now opens with the PATH node that took its place
  belt2: 'belt2', belt3: 'belt3', miner2: 'miner2', miner3: 'miner3', turret: 'turret',
  sow: 'planter',            // the Seed Planter comes with the Field (row 0:45: the herd's grass before the Dungbull)
  convert: 'cage_trap',      // the Neural Graft's conversion is the Cage Trap's catch now (row 0:12)
  blueprint: 'sys:blueprint', // copy and paste a group of machines: with the Assembler (CI 2)
  atomic: 'robotfab',        // the Atomic Pile powers nothing in ODDWORLD before the robot works (RP, CI 5)
};
/** the build menu's entries (V9 1: at most 6 to 0:30): kinds that share an entry show as one card with variants.
 *  The table's own groupings ("Pen (Trough, Straw Bed)", "Sampler + Sequencer") and room fittings are one entry each;
 *  the ROOM tool and its openings are one entry, and so are the two hand benches (Campfire Forge, Field Bench: the pod
 *  fabricator works their recipes by hand; the buildings let an operator run them) */
export const MENU_ENTRY: Record<string, string> = {
  crate: 'fittings', shelf: 'fittings', trough: 'fittings', straw_bed: 'fittings', nest: 'fittings', lamp: 'fittings', cage_trap: 'fittings',
  burner_drill: 'machines', smelter: 'machines',
  // the Power Pole comes with the Smelter (0:08): the core's plug reaches 10 m, a shed's smelter or a lab's benches stand further
  pole: 'machines',
  // the Water Pump (with the Foundry, CI 2: the Boiler's water; the Feed Mixer's wet fodder; the Refinery's plastic) stands with the drills
  pump: 'machines',
  // the Boiler and the Steam Generator (with the Foundry, CI 2: the core's 20 MW runs out with the Foundry and the
  // Assembler, before the Refinery's 30) are one card
  boiler: 'power', steamgen: 'power',
  // the Soil Excavator (with the Kiln, CI 1: Dirt for its concrete, the Foundry's and the Refinery's bill) too
  excavator: 'machines',
  implant_table: 'lab', sampler: 'lab', sequencer: 'lab', splice_rig: 'lab', research_desk: 'lab',
  campfire_forge: 'benches', field_bench: 'benches',
  room: 'room', door: 'room', window: 'room', 'opening:door': 'room', 'opening:window': 'room',
  composter: 'farm', feed_mixer: 'farm', field: 'farm', planter: 'farm',
  // the conveyor marks and the lift are one card (MK I / MK II / MK III / LIFT); the miners stand with the burner drill
  belt2: 'belt', belt3: 'belt', lift: 'belt', miner2: 'machines', miner3: 'machines',
  // the posters (one card, a title each) and the loom that makes their paper
  posters: 'posters', loom: 'posters',
};
/** the menu caps (V9 1): entries at most 6 to 0:30, 12 to 1:00, 20 at 2:00 */
export const menuCap = (min: number) => (min < 30 ? 6 : min <= 60 ? 12 : 20);
/** own keys only: a kind named like an Object member ('constructor') is not looked up on the prototype */
const ownKey = (o: Record<string, string>, k: string) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
/** every poster title (art/posters.ts 'poster_<id>') is one PATH feature: 'posters' */
export const featureOfKind = (kind: string) => ownKey(KIND_ALIAS, kind) ?? (kind.startsWith('poster_') ? 'posters' : kind);
/** the build-menu entry a kind shows under (QA counts distinct entries; the menu may group by it) */
export const entryOf = (kind: string) => ownKey(MENU_ENTRY, featureOfKind(kind)) ?? featureOfKind(kind);

// ------------------------------------------------------------------------------------------------ the herd (beasts-game)
/** what the path reads of a beast (beasts/beast.ts Beast); the beasts system exposes them as game.beasts.all() */
export interface HerdBeast { id: number; lineage: string; tamed?: boolean; jobs?: string[]; implants?: { id: string }[]; dead?: unknown; gen?: number; genome?: unknown; species?: string; archetype?: string | null; needs?: { food: number; rest?: number; comfort?: number }; stress?: { v: number; phase?: string } }
/** the colony's beasts, from whatever the beasts system exposes (game.beasts.all() | .list | game.herd) */
export function herdOf(g: Game | null): HerdBeast[] {
  const G = g ? anyG(g) : null; if (!G) return [];
  const B = G.beasts ?? G.herd;
  try {
    const a = typeof B?.all === 'function' ? B.all() : Array.isArray(B?.list) ? B.list : Array.isArray(B?.beasts) ? B.beasts : Array.isArray(B) ? B : [];
    return (a as HerdBeast[]).filter((b) => b && !b.dead);
  } catch { return []; }
}

// ------------------------------------------------------------------------------------------------ the path
export type NodeState = 'owned' | 'open' | 'poor' | 'locked';
export type Req =
  | { k: 'need'; id: string; ok: boolean }
  | { k: 'step'; id: StepKey; ok: boolean; n: number; of: number }
  | { k: 'ci'; ok: boolean; have: number; need: number }
  | { k: 'rp'; ok: boolean; have: number; need: number };
type Ev = 'unlock' | 'change' | 'step' | 'ci' | 'tier' | 'rp' | 'row';
const ALL = typeof location !== 'undefined' && new URLSearchParams(location.search).has('unlockall');

export class Path {
  private own = new Set<string>();
  private feats = new Set<string>();
  private by = new Map<string, PathNode[]>();
  private fns: Record<string, ((d: any) => void)[]> = {};
  /** lesson steps: hits so far */
  readonly steps: Record<string, number> = {};
  /** the rows whose trigger is met (their world change has fired) */
  readonly rows = new Set<number>();
  /** Colony Index points, and where they came from */
  ci = 0;
  ciLog: { n: number; why: string; t: number }[] = [];
  /** what has already paid CI (room types, beast ids, lineage keys) and the machine items toward the next point */
  readonly paid = { rooms: new Set<string>(), workers: new Set<number>(), lineages: new Set<string>(), items: 0 };
  /** Research Points, and the species the desk has read */
  rp = 0;
  rpLog: { n: number; why: string; t: number }[] = [];
  readonly read = new Set<string>();
  /** the species of the tissue samples in the stores, oldest first (the Research Desk reads them in order) */
  sampleQueue: string[] = [];
  /** the order nodes were opened in (the board shows the newest; the story reads milestones) */
  history: { id: string; t: number }[] = [];
  /** compat with the v7 Unlocks (nobody sets them in V9) */
  quests: unknown = null; social: unknown = null;
  /** a banked row's wait after the row above it (play seconds; the QA shortens it) */
  gap = ROW_GAP;
  /** the build menu's cap (V9 1: 6 entries to 0:30, 12 to 1:00, 20 at 2:00): false holds a row whose new entries would
   *  run the menu over the cap for the play clock until the cap rises (research/index.ts sets it from research/menu.ts) */
  capOk: ((row: number) => boolean) | null = null;
  /** the menu cap for one node's grants (an RP node bought at the desk): research/index.ts sets it */
  capFits: ((grants: string[]) => boolean) | null = null;
  /** play seconds when each row opened, and when each row trigger was met ('step:<key>' | 'ci:<tier>') */
  private rowAt = new Map<number, number>();
  private metAt = new Map<string, number>();
  /** play seconds: the saved sessions' and this session's world clock since it began counting */
  private playedBase = 0; private playedFrom = NaN;
  played() { const t = this.now(); if (Number.isNaN(this.playedFrom)) this.playedFrom = t; return this.playedBase + Math.max(0, t - this.playedFrom); }
  constructor(readonly g: Game | null) {
    for (const n of NODES) for (const f of n.grants) { const a = this.by.get(f) ?? []; a.push(n); this.by.set(f, a); }
    if (ALL) for (const n of NODES) this.own.add(n.id);
    this.refeat();
  }
  on(ev: Ev, fn: (d: any) => void) { (this.fns[ev] ??= []).push(fn); return () => { const a = this.fns[ev]; const i = a?.indexOf(fn) ?? -1; if (i >= 0) a!.splice(i, 1); }; }
  private emit(ev: Ev, d: any) { for (const f of this.fns[ev] ?? []) { try { f(d); } catch (e) { console.error('path', ev, e); } } }
  private G() { return this.g ? anyG(this.g) : null; }
  private now() { return this.g ? gtime(this.g) : 0; }
  private refeat() { this.feats.clear(); for (const id of this.own) for (const f of NODE[id]?.grants ?? []) this.feats.add(f); }

  // ---------------------------------------------------------------- features
  has(feature: string) { return ALL || this.feats.has(feature) || this.feats.has(featureOfKind(feature)); }
  covers(feature: string) { return this.by.has(feature) || this.by.has(featureOfKind(feature)); }
  owns(id: string) { return this.own.has(id); }
  owned() { return [...this.own]; }
  /** every feature open now (sorted: the QA compares it with expect(row)) */
  features() { return [...this.feats].sort(); }
  nodeFor(feature: string): PathNode | null { const a = this.by.get(feature) ?? this.by.get(featureOfKind(feature)); return a?.find((n) => !this.own.has(n.id)) ?? a?.[0] ?? null; }
  lockLine(feature: string): string | null {
    if (this.has(feature)) return null;
    const n = this.nodeFor(feature); if (!n) return 'NOT ON THE PATH';
    return n.row >= 0 ? `PATH: ${ROWS[n.row].trigger.toUpperCase()}` : `PATH: ${n.name.toUpperCase()} (${n.gate.rp} RP)`;
  }

  // ---------------------------------------------------------------- steps, CI, RP
  done(key: StepKey | string) { return (this.steps[key] ?? 0) >= (STEP_NEED[key as StepKey] ?? 1); }
  /** count a lesson step; returns true when this hit completed it */
  step(key: StepKey | string, n = 1): boolean {
    if (this.done(key)) return false;
    const need = STEP_NEED[key as StepKey] ?? 1;
    this.steps[key] = Math.min(need, (this.steps[key] ?? 0) + n);
    this.emit('step', { key, n: this.steps[key], of: need });
    if (this.done(key)) { this.metAt.set('step:' + key, this.played()); this.G()?.emit?.('path-step', { key }); this.tick(); return true; }
    return false;
  }
  get tier() { let t = 0; for (let i = 0; i < CI_TIERS.length; i++) if (this.ci >= CI_TIERS[i]) t = i + 1; return t; }
  /** points to the next tier (0 at the top) */
  get toNext() { const t = this.tier; return t >= CI_TIERS.length ? 0 : CI_TIERS[t] - this.ci; }
  addCI(n: number, why: string) {
    if (!(n > 0)) return;
    // the ranch's own calls for a working beast and a new lineage (beasts/ranch.ts) are paid by research/index.ts's
    // herd poll instead: once a beast, once a lineage born in the colony (not a wild catch), only after Teo
    if (RANCH_DUP.has(why)) return;
    const was = this.tier;
    this.ci += n; this.ciLog.push({ n, why, t: this.now() }); if (this.ciLog.length > 60) this.ciLog.shift();
    this.emit('ci', { n, total: this.ci, why }); this.G()?.emit?.('ci', { n, total: this.ci, why });
    const now = this.tier;
    for (let t = was + 1; t <= now; t++) { this.metAt.set('ci:' + t, this.played()); this.emit('tier', { tier: t }); this.G()?.emit?.('ci-tier', { tier: t, world: CI_WORLD[t] }); }
    if (now !== was) this.tick();
  }
  addRP(n: number, why: string) {
    if (!(n > 0)) return;
    this.rp += n; this.rpLog.push({ n, why, t: this.now() }); if (this.rpLog.length > 60) this.rpLog.shift();
    this.emit('rp', { n, total: this.rp, why }); this.G()?.emit?.('rp', { n, total: this.rp, why });
    this.emit('change', {});
  }
  /** the Research Desk reads one item: a tissue sample (of a species) or survey notes; returns the RP it gave */
  readItem(kind: 'sample' | 'notes', species?: string | null): number {
    let n = 0;
    if (kind === 'notes') n = RP_GAIN.notes;
    else { const sp = species || '?'; n = this.read.has(sp) ? RP_GAIN.sample : RP_GAIN.newSpecies; this.read.add(sp); }
    this.addRP(n, kind === 'notes' ? 'Survey notes' : `Tissue sample${species ? ': ' + species : ''}`);
    return n;
  }

  // ---------------------------------------------------------------- requirements
  rowReached(i: number) {
    const r = ROWS[i]; if (!r) return false;
    return 'step' in r.gate ? this.done(r.gate.step) : this.tier >= r.gate.ci;
  }
  reqs(id: string): Req[] {
    const n = NODE[id]; if (!n) return [];
    const out: Req[] = [];
    for (const r of n.needs) out.push({ k: 'need', id: r, ok: this.own.has(r) });
    if (n.gate.step) out.push({ k: 'step', id: n.gate.step, ok: this.done(n.gate.step), n: this.steps[n.gate.step] ?? 0, of: STEP_NEED[n.gate.step] });
    if (n.gate.ci) out.push({ k: 'ci', ok: this.tier >= n.gate.ci, have: this.tier, need: n.gate.ci });
    if (n.gate.rp) out.push({ k: 'rp', ok: this.rp >= n.gate.rp, have: Math.floor(this.rp), need: n.gate.rp });
    return out;
  }
  state(id: string): NodeState {
    if (this.own.has(id)) return 'owned';
    const rs = this.reqs(id);
    if (rs.some((r) => !r.ok && r.k !== 'rp')) return 'locked';
    // a table node opens with its row, in the table's turn: never by hand ahead of it
    const n = NODE[id]; if (n && n.row >= 0 && !this.rows.has(n.row)) return 'locked';
    return rs.every((r) => r.ok) ? 'open' : 'poor';
  }
  why(id: string): string {
    const n = NODE[id]; if (!n) return 'UNKNOWN';
    if (this.own.has(id)) return 'OWNED';
    const r = this.reqs(id).find((x) => !x.ok);
    // an RP node waits while the build menu is at its cap for the play clock (V9 1: 6 / 12 / 20 entries)
    if (!r && n.row < 0 && this.capFits && !this.capFits(n.grants)) return 'THE BUILD MENU IS FULL FOR NOW';
    if (!r) return n.row >= 0 && !this.rows.has(n.row) ? (n.row > 0 && !this.rows.has(n.row - 1) ? 'AFTER ' + ROWS[n.row - 1].trigger.toUpperCase() : 'NEXT ON THE PATH') : '';
    if (r.k === 'need') return 'NEEDS ' + (NODE[r.id]?.name ?? r.id).toUpperCase();
    if (r.k === 'step') return STEP_TEXT[r.id].toUpperCase();
    if (r.k === 'ci') return `CI TIER ${r.need}`;
    return `${r.need - r.have} RP`;
  }
  /** open a node: table nodes open themselves when their row's trigger is met; RP nodes are bought (free: tests) */
  unlock(id: string, free = false): string {
    const n = NODE[id]; if (!n) return 'UNKNOWN';
    if (this.own.has(id)) return 'OWNED';
    if (!free) {
      const w = this.why(id); if (w) return w;
      if (n.gate.rp) { this.rp -= n.gate.rp; this.emit('rp', { n: -n.gate.rp, total: this.rp, why: n.name }); }
    }
    this.own.add(id); this.refeat();
    this.history.push({ id, t: this.now() });
    const G = this.G();
    this.emit('unlock', { id, node: n }); this.emit('change', { id });
    G?.emit?.('unlock', { id, node: n, grants: n.grants });
    for (const f of n.grants) if (f.startsWith('dock:')) G?.emit?.('dock-unlock', { slot: f.slice(5), node: n });
    return '';
  }
  /** the table's order: a row opens after the row above it, never before ROW_EARLY of its table time, and one whose
   *  trigger was met before that row opened waits `gap` more. Once play is past the table's own time for a row (counted from the landing), its met trigger opens it
   *  anyway: a lesson left undone never stalls the rows below it */
  inTurn(i: number) {
    if (i <= 0) return true;
    const now = this.played(), t0 = this.rowAt.get(0);
    if (t0 !== undefined && now - t0 >= ROWS[i].min * 60) return true;
    if (!this.rows.has(i - 1)) return false;
    // (a QA that shortens the gap to hurry the table skips the floor too)
    if (!ALL && this.gap >= ROW_GAP && t0 !== undefined && now - t0 < ROWS[i].min * 60 * ROW_EARLY) return false;
    const prev = this.rowAt.get(i - 1), met = this.metAt.get(rowKey(i));
    return prev === undefined || met === undefined || met > prev || now - prev >= this.gap;
  }
  /** a row whose trigger is met but waits its turn (the table's order, the banked gap, the menu cap) */
  waiting(i: number) { return !this.rows.has(i) && this.rowReached(i) && (!this.inTurn(i) || (!!this.capOk && !this.capOk(i))); }
  /** rows whose trigger is met open, in the table's order, their nodes and fire their world change (polled; cheap) */
  tick() {
    for (let i = 0; i < ROWS.length; i++) {
      if (this.rows.has(i) || !this.rowReached(i) || !this.inTurn(i)) continue;
      if (this.capOk && !this.capOk(i)) break;
      this.rows.add(i); this.rowAt.set(i, this.played());
      for (const id of ROWS[i].unlocks) if (!this.own.has(id)) this.unlock(id, true);
      this.emit('row', { row: i });
      const G = this.G();
      G?.emit?.('path-row', { row: i, trigger: ROWS[i].trigger });
      for (const w of ROWS[i].world) G?.emit?.('world-change', { id: w, row: i });
    }
  }
  /** compat (v7 Unlocks.toolSlots): the pod's tool drum is the colony's own in V9 */
  toolSlots() { /* nothing to sort */ }

  // ---------------------------------------------------------------- the table as a check
  /** the features the V9 table says are open once rows 0..i have been reached (and nothing bought with RP) */
  static expect(i: number): string[] {
    const s = new Set<string>();
    for (let r = 0; r <= i && r < ROWS.length; r++) for (const id of ROWS[r].unlocks) for (const f of NODE[id].grants) s.add(f);
    return [...s].sort();
  }
  /** the node ids the table opens through row i */
  static expectNodes(i: number): string[] { return ROWS.slice(0, i + 1).flatMap((r) => r.unlocks); }
  /** the highest row reached */
  lastRow() { let m = -1; for (const r of this.rows) m = Math.max(m, r); return m; }

  toJSON() { return { own: [...this.own], history: this.history, steps: this.steps, rows: [...this.rows], rowAt: Object.fromEntries(this.rowAt), played: this.played(), ci: this.ci, ciLog: this.ciLog, paid: { rooms: [...this.paid.rooms], workers: [...this.paid.workers], lineages: [...this.paid.lineages], items: this.paid.items }, rp: this.rp, read: [...this.read], sampleQueue: this.sampleQueue.slice(-200) }; }
  load(d: any) {
    if (!d || typeof d !== 'object') return;
    for (const id of Array.isArray(d.own) ? d.own : []) if (NODE[id]) this.own.add(id);
    if (Array.isArray(d.history)) this.history = d.history.filter((h: any) => h && NODE[h.id]);
    if (d.steps && typeof d.steps === 'object') for (const [k, v] of Object.entries(d.steps)) if (typeof v === 'number') this.steps[k] = v;
    for (const r of Array.isArray(d.rows) ? d.rows : []) if (typeof r === 'number' && ROWS[r]) this.rows.add(r);
    for (const [k, v] of Object.entries(d.rowAt ?? {})) if (ROWS[Number(k)] && typeof v === 'number') this.rowAt.set(Number(k), v);
    this.playedBase = Number(d.played) || 0; this.playedFrom = NaN;
    this.ci = Number(d.ci) || 0; this.ciLog = Array.isArray(d.ciLog) ? d.ciLog : [];
    const p = d.paid ?? {};
    for (const x of p.rooms ?? []) this.paid.rooms.add(String(x));
    for (const x of p.workers ?? []) this.paid.workers.add(Number(x));
    for (const x of p.lineages ?? []) this.paid.lineages.add(String(x));
    this.paid.items = Number(p.items) || 0;
    this.rp = Number(d.rp) || 0;
    for (const x of d.read ?? []) this.read.add(String(x));
    if (Array.isArray(d.sampleQueue)) this.sampleQueue = d.sampleQueue.map(String);
    this.refeat();
  }
}
