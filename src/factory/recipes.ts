// Recipes: what each kind of machine makes, from what, and how long one cycle takes (at 100% speed, no operator).
// Rates in the statistics sheet are computed from these (per minute = 60 / t * n).
import type { ItemId } from './items';

export type Station = 'smelter' | 'foundry' | 'constructor' | 'assembler' | 'manufacturer' | 'refinery' | 'shed' | 'boiler' | 'reactor' | 'lab' | 'robotfab'
  // V9 (src/game/V9.md 2.5, 2.6): the hand stations, the bio chain and the cyberware line
  | 'forge' | 'bench' | 'saw' | 'kiln' | 'compost' | 'mixer' | 'loom' | 'sampler' | 'sequencer' | 'implant' | (string & {});
export type Stack = Partial<Record<ItemId, number>>;
export interface Recipe {
  id: string; name: string; at: Station; in: Stack; out: Stack; t: number;
  /** skill node that unlocks it (else available with the machine) */
  skill?: string;
  /** a robot the robot foundry rolls out (instead of items) */
  robot?: string;
  /** research points a lab cycle yields */
  research?: number;
  /** seconds of play before it can run (V9: the robot foundry's bots and the Mind Crown come after 2 h) */
  late?: number;
}
/** V9 2.5 / 2.6: what "after 2 h" means */
export const LATE_S = 2 * 3600;
const R = (id: string, at: Station, name: string, inp: Stack, out: Stack, t: number, x: Partial<Recipe> = {}): Recipe => ({ id, at, name, in: inp, out, t, ...x });

export const RECIPES: Recipe[] = [
  // smelter
  R('iron_ingot', 'smelter', 'Iron Ingot', { ore: 1 }, { iron_ingot: 1 }, 2),
  R('copper_ingot', 'smelter', 'Copper Ingot', { copper_ore: 1 }, { copper_ingot: 1 }, 2),
  R('glass', 'smelter', 'Glass', { sand: 3 }, { glass: 2 }, 3),
  R('pellet_ingot', 'smelter', 'Iron Ingot (pellets)', { iron_pellet: 2 }, { iron_ingot: 2 }, 1.5),
  R('bead_glass', 'smelter', 'Glass (beads)', { glass_bead: 2 }, { glass: 2 }, 2),
  // foundry
  R('steel_ingot', 'foundry', 'Steel Ingot', { ore: 2, coal: 2 }, { steel_ingot: 2 }, 4),
  R('steel_carbon', 'foundry', 'Steel (charcoal)', { iron_ingot: 2, carbon: 3 }, { steel_ingot: 2 }, 5),
  R('quartz_glass', 'foundry', 'Quartz Glass', { crystal: 1, soil: 2 }, { glass: 3 }, 4),
  // constructor
  R('iron_plate', 'constructor', 'Iron Plate', { iron_ingot: 3 }, { iron_plate: 2 }, 4),
  R('iron_rod', 'constructor', 'Iron Rod', { iron_ingot: 1 }, { iron_rod: 1 }, 2),
  R('screw', 'constructor', 'Screws', { iron_rod: 1 }, { screw: 4 }, 3),
  R('copper_wire', 'constructor', 'Copper Wire', { copper_ingot: 1 }, { copper_wire: 2 }, 2),
  R('cable', 'constructor', 'Cable', { copper_wire: 2 }, { cable: 1 }, 2),
  R('steel_beam', 'constructor', 'Steel Beam', { steel_ingot: 3 }, { steel_beam: 1 }, 4),
  R('gear', 'constructor', 'Gear', { iron_plate: 1 }, { gear: 1 }, 3),
  R('silk_cable', 'constructor', 'Cable (silk-wound)', { silk: 2, copper_wire: 1 }, { cable: 2 }, 2),
  R('pellet_rod', 'constructor', 'Iron Rod (pellets)', { iron_pellet: 1 }, { iron_rod: 1 }, 1.5),
  // assembler
  R('reinforced_plate', 'assembler', 'Reinforced Plate', { iron_plate: 4, screw: 8 }, { reinforced_plate: 1 }, 8),
  R('rotor', 'assembler', 'Rotor', { iron_rod: 3, screw: 10 }, { rotor: 1 }, 8),
  R('frame', 'assembler', 'Modular Frame', { reinforced_plate: 2, iron_rod: 4 }, { frame: 1 }, 12),
  R('circuit', 'assembler', 'Circuit Board', { copper_wire: 2, plastic: 1 }, { circuit: 1 }, 6),
  R('vacuum_tube', 'assembler', 'Vacuum Tube', { glass: 1, copper_wire: 1 }, { vacuum_tube: 1 }, 4),
  R('motor', 'assembler', 'Motor', { rotor: 1, cable: 2 }, { motor: 1 }, 10),
  R('ammo', 'assembler', 'Ammunition', { copper_ingot: 1, coal: 1 }, { ammo: 6 }, 4),
  R('ammo_carbon', 'assembler', 'Ammunition (black powder)', { iron_plate: 1, carbon: 2 }, { ammo: 4 }, 4),
  R('report', 'assembler', 'Survey Report', { iron_plate: 2, copper_wire: 2 }, { report: 1 }, 6),
  R('cortex_chip', 'assembler', 'Cortex Chip (N2)', { circuit: 1, vacuum_tube: 1, copper_wire: 2 }, { cortex_chip: 1 }, 12),
  // manufacturer
  R('servo', 'manufacturer', 'Servo', { motor: 1, gear: 2, circuit: 1 }, { servo: 1 }, 14),
  R('control_unit', 'manufacturer', 'Control Unit', { circuit: 2, vacuum_tube: 3, crystal: 1 }, { control_unit: 1 }, 18),
  R('heavy_frame', 'manufacturer', 'Heavy Frame', { frame: 2, steel_beam: 3, concrete: 6 }, { heavy_frame: 1 }, 20),
  R('reactor_core', 'manufacturer', 'Reactor Core', { crystal: 4, steel_beam: 2, circuit: 1 }, { reactor_core: 1 }, 24),
  R('tape', 'manufacturer', 'Data Tape', { circuit: 1, vacuum_tube: 1, plastic: 2 }, { tape: 1 }, 12),
  // refinery
  R('rubber', 'refinery', 'Rubber', { carbon: 2, water: 1 }, { rubber: 2 }, 4),
  R('plastic', 'refinery', 'Bakelite', { coal: 2, water: 1 }, { plastic: 2 }, 5),
  R('plastic_carbon', 'refinery', 'Bakelite (plant)', { carbon: 3, water: 2 }, { plastic: 1 }, 5),
  R('cable_rubber', 'refinery', 'Rubber Cable', { copper_wire: 1, rubber: 1 }, { cable: 2 }, 3),
  R('resin_plastic', 'refinery', 'Bakelite (resin)', { resin: 2 }, { plastic: 3 }, 4),
  R('resin_rubber', 'refinery', 'Rubber (resin)', { resin: 1, water: 1 }, { rubber: 2 }, 3),
  R('oil_plastic', 'refinery', 'Plastic (bio-oil)', { bio_oil: 2, water: 1 }, { plastic: 3 }, 4),
  R('herbicide', 'refinery', 'Herbicide', { bio_oil: 1, carbon: 1 }, { herbicide: 2 }, 5),
  R('herbicide_coal', 'refinery', 'Herbicide (coal tar)', { coal: 2, water: 1 }, { herbicide: 1 }, 5),
  R('oil_plastic_beast', 'refinery', 'Plastic (beast oil)', { oil: 2, water: 1 }, { plastic: 3 }, 4),
  R('oil_rubber', 'refinery', 'Rubber (beast oil)', { oil: 1, water: 1 }, { rubber: 2 }, 4),
  R('reagent_ash', 'refinery', 'Reagent (lye)', { ash: 2, water: 1 }, { reagent: 1 }, 6),
  R('reagent_salt', 'refinery', 'Reagent (brine salts)', { salt: 1, water: 1 }, { reagent: 1 }, 5),
  // grow shed: the planet's own species, from seed (registered per region: factory/v9.ts registerGrowRecipes)
  // ---------------------------------------------------------------- V9 hand stations (src/game/V9.md 2.6)
  // Campfire Forge: a stone hearth and a bellows; wood-fired, slow, no power
  R('forge_iron', 'forge', 'Iron Ingot (wood fire)', { ore: 2, wood: 1 }, { iron_ingot: 1 }, 10),
  R('forge_iron_charcoal', 'forge', 'Iron Ingot (charcoal)', { ore: 2, charcoal: 1 }, { iron_ingot: 2 }, 10),
  R('forge_copper', 'forge', 'Copper Ingot (wood fire)', { copper_ore: 2, wood: 1 }, { copper_ingot: 1 }, 10),
  R('forge_charcoal', 'forge', 'Charcoal (clamp)', { wood: 2 }, { charcoal: 1 }, 16),
  // Field Bench: vice, anvil, hand tools; Unit 07 (or an operator) works it
  R('neural_tab', 'bench', 'Neural Tab (N1)', { copper_wire: 2, iron_plate: 1 }, { neural_tab: 1 }, 10),
  R('bench_plate', 'bench', 'Iron Plate (hammered)', { iron_ingot: 2 }, { iron_plate: 1 }, 12),
  R('bench_rod', 'bench', 'Iron Rod (drawn by hand)', { iron_ingot: 1 }, { iron_rod: 1 }, 8),
  R('bench_gear', 'bench', 'Gear (filed)', { iron_plate: 1 }, { gear: 1 }, 10),
  R('bench_wire', 'bench', 'Copper Wire (drawn by hand)', { copper_ingot: 1 }, { copper_wire: 1 }, 8),
  R('bench_planks', 'bench', 'Planks (hand saw)', { wood: 1 }, { plank: 4 }, 12),
  R('ink', 'bench', 'Ink (charcoal in beast oil)', { charcoal: 1, oil: 1 }, { ink: 2 }, 6),
  R('ink_bio', 'bench', 'Ink (charcoal in bio-oil)', { charcoal: 1, bio_oil: 1 }, { ink: 2 }, 6),
  // Kiln: concrete (soil and carbon); bricks and charcoal come from the chains (logistics/recipes.ts)
  R('kiln_concrete', 'kiln', 'Concrete', { soil: 2, carbon: 1 }, { concrete: 2 }, 8),
  R('kiln_brick_wood', 'kiln', 'Fired Brick (wood fire)', { clay: 3, wood: 1 }, { brick: 4 }, 12),
  // (the excavator's dirt: nothing on the map gives clay to a claw, so the first bricks are fired from plain earth)
  R('kiln_brick_soil', 'kiln', 'Fired Brick (earth)', { soil: 4, wood: 1 }, { brick: 3 }, 14),
  // ---------------------------------------------------------------- V9 bio chain
  R('compost_leaves', 'compost', 'Fertilizer (dung and leaves)', { dung: 2, leaves: 3 }, { fertilizer: 2 }, 20),
  R('compost_fibre', 'compost', 'Fertilizer (dung and stalks)', { dung: 2, fibre: 3 }, { fertilizer: 2 }, 20),
  R('compost_grass', 'compost', 'Fertilizer (dung and cuttings)', { dung: 2, grass: 3 }, { fertilizer: 2 }, 20),
  R('compost_biomass', 'compost', 'Fertilizer (dung and biomass)', { dung: 3, carbon: 2 }, { fertilizer: 2 }, 24),
  R('fodder_grass', 'mixer', 'Fodder (grass)', { grass: 4, water: 1 }, { fodder: 2 }, 8),
  R('fodder_leaves', 'mixer', 'Fodder (leaf)', { leaves: 6, water: 1 }, { fodder: 1 }, 8),
  R('fodder_tuber', 'mixer', 'Fodder (grass and tubers)', { grass: 3, tuber: 1 }, { fodder: 3 }, 10),
  R('cloth_wool', 'loom', 'Cloth (wool)', { wool: 3 }, { cloth: 1 }, 10),
  R('cloth_silk', 'loom', 'Cloth (silk)', { silk: 3 }, { cloth: 1 }, 8),
  R('cloth_fibre', 'loom', 'Cloth (plant fibre)', { fibre: 6 }, { cloth: 1 }, 14),
  R('paper', 'loom', 'Paper (rag pulp)', { cloth: 1, water: 1 }, { paper: 4 }, 8),
  // the gene line: Sampler -> Sequencer -> the Splice Rig (src/beasts)
  R('sample_biopsy', 'sampler', 'Tissue Sample (biopsy)', { tissue: 1 }, { tissue_sample: 1 }, 10),
  R('sample_blood', 'sampler', 'Tissue Sample (blood)', { blood_sample: 1 }, { tissue_sample: 1 }, 8),
  R('gene_vial', 'sequencer', 'Gene Vial', { tissue_sample: 1, reagent: 1 }, { gene_vial: 1 }, 40),
  // the cyberware line (N3, N4 and the cy_* parts at the Implant Fab: factory/v9.ts registers the parts)
  R('cortex_lattice', 'implant', 'Cortex Lattice (N3)', { control_unit: 1, circuit: 2, silk: 2 }, { cortex_lattice: 1 }, 30),
  R('mind_crown', 'implant', 'Mind Crown (N4)', { control_unit: 2, crystal: 2, steel_beam: 1 }, { mind_crown: 1 }, 60, { late: LATE_S }),
  // power
  R('burn_coal', 'boiler', 'Burn Coal', { coal: 1, water: 1 }, { steam: 4 }, 8),
  R('burn_carbon', 'boiler', 'Burn Carbon', { carbon: 1, water: 1 }, { steam: 2 }, 4),
  R('burn_algae', 'boiler', 'Burn Algae Fuel', { algae_fuel: 1, water: 1 }, { steam: 6 }, 12),
  R('burn_oil', 'boiler', 'Burn Bio-Oil', { bio_oil: 1, water: 1 }, { steam: 4 }, 8),
  R('fission', 'reactor', 'Fission', { reactor_core: 1, water: 4 }, {}, 60),
  // research lab
  R('study_report', 'lab', 'Study Reports', { report: 1 }, {}, 10, { research: 1 }),
  R('study_tape', 'lab', 'Run Data Tapes', { tape: 1 }, {}, 12, { research: 4 }),
  // robot foundry: robot kinds come from the robots contract; the foundry calls spawnRobot when a cycle completes
  R('bot_scout', 'robotfab', 'Scout', { frame: 1, servo: 2, circuit: 1 }, {}, 30, { robot: 'scout', late: LATE_S }),
  R('bot_worker', 'robotfab', 'Worker Bot', { frame: 1, motor: 1, rotor: 2 }, {}, 30, { robot: 'worker', late: LATE_S }),
  R('bot_trooper', 'robotfab', 'Trooper', { frame: 2, servo: 2, control_unit: 1, ammo: 20 }, {}, 45, { robot: 'trooper', late: LATE_S }),
  R('bot_heavy', 'robotfab', 'Heavy', { heavy_frame: 1, servo: 4, control_unit: 1, ammo: 30 }, {}, 70, { robot: 'heavy', late: LATE_S }),
  R('bot_artillery', 'robotfab', 'Artillery', { heavy_frame: 1, steel_beam: 4, control_unit: 1, ammo: 40 }, {}, 80, { robot: 'artillery', late: LATE_S }),
  R('bot_walker', 'robotfab', 'Walker', { heavy_frame: 2, servo: 6, control_unit: 2, reactor_core: 1 }, {}, 120, { robot: 'walker', late: LATE_S }),
];
export const RECIPE: Record<string, Recipe> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
/** add a recipe (another system's machines or refining steps); a station may be a registered building's own */
export function registerRecipe(r: Recipe) { const k = RECIPES.findIndex((q) => q.id === r.id); if (k >= 0) RECIPES[k] = r; else RECIPES.push(r); RECIPE[r.id] = r; }
export const recipesAt = (s: Station) => RECIPES.filter((r) => r.at === s);
/** items per minute a recipe makes (or uses) of one item at speed 1 */
export const perMin = (r: Recipe, n: number) => (60 / r.t) * n;
