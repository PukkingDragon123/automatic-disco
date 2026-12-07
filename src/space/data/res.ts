// MERIDIAN's resources (pure data, V9 section 3): the four life-support stocks (O2, water, power, food) and the three
// building materials dug out of the asteroid (ore, ice, carbon). Each has a stencil name, a short tag, its unit, an
// accent colour from the master palette, the Blender prop its HUD icon is rendered from (src/space/ui/icons.ts) and a
// one-line description for tooltips. The base sim (src/space/rock/sim.ts) keeps the numbers.
export type ResK = 'o2' | 'water' | 'power' | 'food' | 'ore' | 'ice' | 'carbon';
export const LIFE: ResK[] = ['o2', 'water', 'power', 'food'];
export const MATS: ResK[] = ['ore', 'ice', 'carbon'];
export const RES_KEYS: ResK[] = [...LIFE, ...MATS];
export type Mat = 'ore' | 'ice' | 'carbon';
export type Cost = Partial<Record<Mat, number>>;

export interface ResInfo {
  name: string; short: string; unit: string;
  /** accent (gauge fill, overlay tint) and its dark partner */
  col: string; dark: string;
  /** the Blender prop the icon is rendered from */
  model: string;
  desc: string;
}
export const RES: Record<ResK, ResInfo> = {
  o2: { name: 'OXYGEN', short: 'O2', unit: 'm3', col: '#95ccb0', dark: '#274f47', model: 'space/item_o2',
    desc: 'Breathable air in the tunnels. Each crew member breathes it from the tile they stand on; electrolyzers split water to make more, hydroponics add a little. Freshly dug rock holds none: new tunnels thin the air.' },
  water: { name: 'WATER', short: 'H2O', unit: 'L', col: '#6f99c5', dark: '#15264f', model: 'space/item_water',
    desc: 'Melted from mined ice by an Ice Melter and kept in the lander and water tanks. Electrolyzers and hydroponics drink it; the crew needs a little too.' },
  power: { name: 'POWER', short: 'PWR', unit: 'kJ', col: '#d7a856', dark: '#503a1a', model: 'space/item_power',
    desc: 'Stored charge in the lander cell and battery banks. Solar wings on the crust charge it while the sun is up; an RTG never stops. Every machine draws on it; when it runs dry, machines slow to what the panels give.' },
  food: { name: 'FOOD', short: 'FOOD', unit: 'meals', col: '#a8d09d', dark: '#1f5532', model: 'space/item_food',
    desc: 'Ration packs from the lander, then greens from hydroponic racks a crew member tends. Each crew member eats a meal about every four minutes.' },
  ore: { name: 'ORE', short: 'ORE', unit: 'kg', col: '#c36530', dark: '#4e2817', model: 'space/pile_ore',
    desc: 'Metal ore and broken rock: frames, plating and machine bodies are made of it. Dig ore veins (rust-stained, with metal nodules) for the most.' },
  ice: { name: 'ICE', short: 'ICE', unit: 'kg', col: '#cfd3cb', dark: '#5c6876', model: 'space/pile_ice',
    desc: 'Water ice from the pale veins. Melt it for water; some builds need it as coolant.' },
  carbon: { name: 'CARBON', short: 'C', unit: 'kg', col: '#8e9190', dark: '#222225', model: 'space/pile_carbon',
    desc: 'Black carbon seams: seals, insulation, power cells and drone parts.' },
};
