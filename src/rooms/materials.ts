// The shell materials (V9.md 2.7): what a room's walls and roof are built from. One UNIT is one of the material's
// item: a plank, a brick, an iron plate (sheet iron), a concrete block, a reinforced plate (steel).
//   SHELL_MATS[id]   from, item, wall HP per metre, insulation, beauty, seconds per unit (a builder beast at 1.0)
//   FLOORS[id]       optional floors (0.5 unit/m² of their own item); dirt is free
//   BUILDERS         seconds per unit-second of work: a builder beast lays 1 unit/s of plank, the pod's drones and arms (robot) are slower

export type ShellMatId = 'plank' | 'brick' | 'sheet_iron' | 'concrete' | 'steel';
export interface ShellMat {
  id: ShellMatId; name: string;
  /** the item one unit is */
  item: string;
  /** what it is made from (the readout's hint) */
  from: string;
  hpPerM: number; insulation: number; beauty: number;
  /** seconds per unit for a builder beast */
  sPerUnit: number;
  /** wooden walls (a Smelthouse needs non-wood walls) */
  wood: boolean;
  /** what unlocks it (V9 section 1 table), for the readout's locked hint */
  unlock: string;
}
export const SHELL_MATS: Record<ShellMatId, ShellMat> = {
  plank: { id: 'plank', name: 'Plank', item: 'plank', from: 'wood', hpPerM: 60, insulation: 2, beauty: 1, sPerUnit: 1.0, wood: true, unlock: '10 plates by hand' },
  brick: { id: 'brick', name: 'Brick', item: 'brick', from: 'clay (Kiln)', hpPerM: 150, insulation: 3, beauty: 2, sPerUnit: 1.5, wood: false, unlock: 'CI 1' },
  sheet_iron: { id: 'sheet_iron', name: 'Sheet iron', item: 'iron_plate', from: 'iron plate', hpPerM: 120, insulation: 1, beauty: 0, sPerUnit: 1.2, wood: false, unlock: 'CI 4' },
  concrete: { id: 'concrete', name: 'Concrete', item: 'concrete', from: 'soil + carbon', hpPerM: 250, insulation: 3, beauty: 0, sPerUnit: 2.0, wood: false, unlock: 'CI 5' },
  steel: { id: 'steel', name: 'Steel', item: 'reinforced_plate', from: 'reinforced plate', hpPerM: 400, insulation: 2, beauty: 1, sPerUnit: 2.0, wood: false, unlock: 'after 2 h' },
};
export const SHELL_MAT_IDS = Object.keys(SHELL_MATS) as ShellMatId[];

export type FloorId = 'plank' | 'brick' | 'sheet' | 'concrete' | 'steel';
export interface FloorDef { id: FloorId; name: string; item: string; sPerUnit: number; beauty: number; /** counts as a tiled / cast floor (Gene Lab) */ hard: boolean }
export const FLOORS: Record<FloorId, FloorDef> = {
  plank: { id: 'plank', name: 'Plank floor', item: 'plank', sPerUnit: 1.0, beauty: 4, hard: false },
  brick: { id: 'brick', name: 'Brick paving', item: 'brick', sPerUnit: 1.5, beauty: 4, hard: false },
  sheet: { id: 'sheet', name: 'Tread plate', item: 'iron_plate', sPerUnit: 1.2, beauty: 1, hard: false },
  concrete: { id: 'concrete', name: 'Concrete floor', item: 'concrete', sPerUnit: 2.0, beauty: 2, hard: true },
  steel: { id: 'steel', name: 'Steel deck', item: 'reinforced_plate', sPerUnit: 2.0, beauty: 2, hard: true },
};
/** the floor that matches a shell material (the readout's default when a floor is ticked) */
export const FLOOR_FOR: Record<ShellMatId, FloorId> = { plank: 'plank', brick: 'brick', sheet_iron: 'sheet', concrete: 'concrete', steel: 'steel' };

/** seconds of a builder's time per unit-second of work (sPerUnit 1.0 = one unit) */
export const BUILDERS = { beast: 1.0, robot: 1.5 } as const;
export type BuilderKind = keyof typeof BUILDERS;
