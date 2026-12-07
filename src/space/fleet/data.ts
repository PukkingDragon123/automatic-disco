// MERIDIAN's fleet data (pure, V9 section 3): the factions of the sector, the seven hull classes (the player's two, the
// three merchant classes that roam the lanes, the pirates' two), their weapons, and the goods that move between the
// stations. The battle sim (src/space/battle/sim.ts), the sector (src/space/starmap/sector.ts) and the trade screen
// read these numbers; every model named here is a Blender GLB (tools/blender/models/space_ship_*.py).
import type { Mat } from '../data/res';

export type Faction = 'unaa' | 'kessler' | 'halcyon' | 'guild' | 'pirate';
export interface FactionDef {
  name: string; short: string;
  /** badge colours: field, rim / dark, ink */
  col: string; dark: string; ink: string;
  /** the two-letter mark on its badge */
  mark: string;
  desc: string;
}
export const FACTIONS: Record<Faction, FactionDef> = {
  unaa: { name: 'UNAA MERIDIAN', short: 'UNAA', col: '#e8e2c8', dark: '#3f5362', ink: '#13161c', mark: 'UN', desc: 'Your own flag: the rock, its crew and the ships UNIT 07 flies for them.' },
  kessler: { name: 'KESSLER COMBINE', short: 'KESSLER', col: '#e0a83a', dark: '#5a3a10', ink: '#13161c', mark: 'KC', desc: 'Bulk haulers and ore buyers. They pay well for ore and carbon and sell machine parts cheap.' },
  halcyon: { name: 'HALCYON WATERWORKS', short: 'HALCYON', col: '#5a86d0', dark: '#15264f', ink: '#e8e4d4', mark: 'HW', desc: 'Ice tankers and fuel depots. Thirsty for ice; their fuel is the cheapest in the sector.' },
  guild: { name: 'FREE TRADERS GUILD', short: 'GUILD', col: '#e8e4d4', dark: '#8c2920', ink: '#8c2920', mark: 'FT', desc: 'Fast clippers and a free port. They deal in munitions and buy salvage by the tonne.' },
  pirate: { name: 'RED THIRTEEN', short: 'PIRATES', col: '#d8503a', dark: '#2a0a08', ink: '#13161c', mark: 'XIII', desc: 'Corsairs out of a gutted rock at the edge of the sector. They raid lanes, merchants and claims.' },
};

// ------------------------------------------------------------------ weapons
export type WeaponId = 'autocannon' | 'pd_gun' | 'heavy_cannon' | 'missile';
export interface WeaponDef {
  name: string; kind: 'gun' | 'missile';
  /** damage per hit, rounds per second, muzzle speed m/s, reach m, spread rad, shell mass kg (impulse on a hit) */
  dmg: number; rof: number; speed: number; range: number; spread: number; mass: number;
  /** turret slew rad/s (guns) */
  slew: number;
  desc: string;
}
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  autocannon: { name: 'AUTOCANNON 30', kind: 'gun', dmg: 2.2, rof: 3.2, speed: 420, range: 260, spread: 0.035, mass: 18, slew: 2.4, desc: 'A twin 30 mm autocannon on a turret ring. Steady fire, good on shields; also swats missiles in flight.' },
  pd_gun: { name: 'PD GUN 20', kind: 'gun', dmg: 1.1, rof: 4, speed: 460, range: 200, spread: 0.05, mass: 8, slew: 3.2, desc: 'A light point-defence gun: weak on hulls, quick on missiles.' },
  heavy_cannon: { name: 'MASS DRIVER 60', kind: 'gun', dmg: 6.5, rof: 1.0, speed: 360, range: 290, spread: 0.025, mass: 70, slew: 1.5, desc: 'A long single-barrel mass driver. Slow, but each slug shoves a hull round.' },
  missile: { name: 'SEEKER MISSILE', kind: 'missile', dmg: 30, rof: 0.25, speed: 150, range: 420, spread: 0.2, mass: 140, slew: 0, desc: 'A guided missile with a shaped charge. Shields soak half of it; guns can shoot it down.' },
};

// ------------------------------------------------------------------ hull classes
export type ClassId = 'cutter' | 'frigate' | 'hauler' | 'tanker' | 'clipper' | 'raider' | 'marauder';
export interface ClassDef {
  id: ClassId; name: string; role: string; faction: Faction; model: string;
  /** length m (labels, camera), collision radius m, mass t */
  length: number; radius: number; mass: number;
  hull: number; shield: number; /** shield regen per s once 4 s pass without a hit */ regen: number;
  /** fraction of hull damage the armour turns aside */ armor: number;
  /** thrust m/s^2, top speed m/s, turn rad/s */
  thrust: number; speed: number; turn: number;
  /** the guns, one per turret node */
  guns: { node: string; w: WeaponId }[];
  /** missile launch anchors and the magazine */
  launchers: string[]; magazine: number;
  /** loose parts that tear off as the hull is beaten down (x_* nodes in the GLB), engine anchors */
  loose: string[]; engines: string[];
  /** hold (cargo units), fuel per 100 map units of travel, sector speed (map units per s) */
  cargo: number; fuel: number; warp: number;
  /** yard price CR, and the base build: rock materials + machine parts */
  price: number; build?: { cost: Partial<Record<Mat, number>>; parts: number; time: number };
  desc: string;
}
export const CLASSES: Record<ClassId, ClassDef> = {
  cutter: {
    id: 'cutter', name: 'CUTTER', role: 'ESCORT', faction: 'unaa', model: 'space/ship_cutter', length: 16, radius: 7, mass: 420,
    hull: 380, shield: 140, regen: 7, armor: 0.1, thrust: 26, speed: 46, turn: 1.25,
    guns: [{ node: 'turret', w: 'autocannon' }], launchers: ['msl_0'], magazine: 6,
    loose: ['x_wing_l', 'x_wing_r', 'x_mast'], engines: ['eng_0', 'eng_1', 'eng_2'],
    cargo: 50, fuel: 4, warp: 11, price: 900, build: { cost: { ore: 140, carbon: 50 }, parts: 6, time: 150 },
    desc: 'A light UNAA escort: a twin autocannon, a four-round missile pod and a good shield for its size. Quick to turn.',
  },
  frigate: {
    id: 'frigate', name: 'FRIGATE', role: 'GUNSHIP', faction: 'unaa', model: 'space/ship_frigate', length: 26, radius: 11, mass: 1100,
    hull: 820, shield: 260, regen: 11, armor: 0.2, thrust: 15, speed: 34, turn: 0.75,
    guns: [{ node: 'turret', w: 'autocannon' }, { node: 'turret_b', w: 'autocannon' }], launchers: ['msl_0', 'msl_1'], magazine: 12,
    loose: ['x_rad_l', 'x_rad_r', 'x_mast'], engines: ['eng_0', 'eng_1', 'eng_2'],
    cargo: 90, fuel: 7, warp: 9, price: 2300, build: { cost: { ore: 320, carbon: 120, ice: 40 }, parts: 14, time: 300 },
    desc: 'A gunship with an armoured prow, two twin turrets and two missile pods. Slow to turn; hard to kill.',
  },
  hauler: {
    id: 'hauler', name: 'BULK HAULER', role: 'MERCHANT', faction: 'kessler', model: 'space/ship_hauler', length: 36, radius: 13, mass: 2600,
    hull: 760, shield: 100, regen: 4, armor: 0.15, thrust: 7, speed: 22, turn: 0.4,
    guns: [{ node: 'turret', w: 'pd_gun' }], launchers: [], magazine: 0,
    loose: ['x_cargo_a', 'x_cargo_b'], engines: ['eng_0', 'eng_1', 'eng_2', 'eng_3'],
    cargo: 160, fuel: 8, warp: 6, price: 0,
    desc: 'A Kessler Combine spine hauler: six containers of ore, carbon and parts on an open truss. Thick but slow.',
  },
  tanker: {
    id: 'tanker', name: 'ICE TANKER', role: 'MERCHANT', faction: 'halcyon', model: 'space/ship_tanker', length: 31, radius: 11, mass: 2000,
    hull: 600, shield: 130, regen: 5, armor: 0.1, thrust: 8, speed: 24, turn: 0.45,
    guns: [{ node: 'turret', w: 'pd_gun' }], launchers: [], magazine: 0,
    loose: ['x_tank', 'x_boom'], engines: ['eng_0', 'eng_1'],
    cargo: 130, fuel: 7, warp: 6.5, price: 0,
    desc: 'A Halcyon Waterworks tanker: three insulated spheres of ice slurry and fuel. Hit a tank and it vents.',
  },
  clipper: {
    id: 'clipper', name: 'CLIPPER', role: 'MERCHANT', faction: 'guild', model: 'space/ship_clipper', length: 19, radius: 8, mass: 500,
    hull: 320, shield: 120, regen: 6, armor: 0.05, thrust: 24, speed: 52, turn: 1.1,
    guns: [{ node: 'turret', w: 'autocannon' }], launchers: [], magazine: 0,
    loose: ['x_wing_l', 'x_wing_r'], engines: ['eng_0', 'eng_1'],
    cargo: 60, fuel: 4, warp: 9, price: 0,
    desc: 'A Free Traders Guild clipper: small holds, big engines. Carries munitions and parts; runs when it can.',
  },
  raider: {
    id: 'raider', name: 'RAIDER', role: 'PIRATE', faction: 'pirate', model: 'space/ship_raider', length: 15, radius: 7, mass: 380,
    hull: 280, shield: 60, regen: 4, armor: 0.1, thrust: 28, speed: 50, turn: 1.3,
    guns: [{ node: 'turret', w: 'heavy_cannon' }], launchers: [], magazine: 0,
    loose: ['x_rad', 'x_plate', 'x_mast'], engines: ['eng_0', 'eng_1'],
    cargo: 20, fuel: 4, warp: 10, price: 0,
    desc: 'A cobbled pirate raider: a ram prow, scrap plate and one big mass driver. Fast and mean, thin-skinned.',
  },
  marauder: {
    id: 'marauder', name: 'MARAUDER', role: 'PIRATE', faction: 'pirate', model: 'space/ship_marauder', length: 25, radius: 10, mass: 1000,
    hull: 640, shield: 160, regen: 6, armor: 0.2, thrust: 14, speed: 32, turn: 0.7,
    guns: [{ node: 'turret', w: 'heavy_cannon' }, { node: 'turret_b', w: 'autocannon' }], launchers: ['msl_0'], magazine: 6,
    loose: ['x_armor_l', 'x_armor_r'], engines: ['eng_0', 'eng_1', 'eng_2'],
    cargo: 50, fuel: 7, warp: 8, price: 0,
    desc: 'A freighter the Red Thirteen took and welded slab armour onto: a mass driver, an autocannon and a missile rack.',
  },
};
export const PLAYER_CLASSES: ClassId[] = ['cutter', 'frigate'];
export const MERCHANT_CLASSES: ClassId[] = ['hauler', 'tanker', 'clipper'];
export const MAX_FLEET = 3;
export const SHIP_NAMES = ['SPARROW', 'HALBERD', 'LANTERN', 'TALLOW', 'MAGPIE', 'BRASS ROOK'];

/** a rough fighting worth: durability x firepower (the auto-resolve's odds and the contact panel's bars) */
export function worth(c: ClassId, hullFrac = 1, missiles = 0): number {
  const d = CLASSES[c];
  let dps = 0;
  for (const g of d.guns) { const w = WEAPONS[g.w]; dps += w.dmg * w.rof * (g.w === 'heavy_cannon' ? 1.0 : g.w === 'autocannon' ? 0.9 : 0.6); }
  dps += Math.min(missiles, d.magazine) > 0 ? WEAPONS.missile.dmg * 0.18 * d.launchers.length : 0;
  return Math.sqrt((d.hull * hullFrac + d.shield) * (1 + d.armor) * dps) * 2;
}

// ------------------------------------------------------------------ goods
export type GoodId = 'ore' | 'ice' | 'carbon' | 'fuel' | 'missiles' | 'parts' | 'salvage';
export const GOOD_IDS: GoodId[] = ['ore', 'ice', 'carbon', 'fuel', 'missiles', 'parts', 'salvage'];
export interface GoodDef { name: string; unit: string; price: number; model: string; desc: string; /** hold space per unit */ bulk: number; mat?: Mat }
export const GOODS: Record<GoodId, GoodDef> = {
  ore: { name: 'ORE', unit: 't', price: 6, model: 'space/pile_ore', bulk: 1, mat: 'ore', desc: 'Metal ore off the rock. Kessler pays best; load it at home from the base stores.' },
  ice: { name: 'ICE', unit: 't', price: 5, model: 'space/pile_ice', bulk: 1, mat: 'ice', desc: 'Water ice. Halcyon buys it for their tankers; at home the base melts it, or refines it into fuel.' },
  carbon: { name: 'CARBON', unit: 't', price: 9, model: 'space/pile_carbon', bulk: 1, mat: 'carbon', desc: 'Carbon from the black seams: seals, cells and composites. Wanted everywhere.' },
  fuel: { name: 'FUEL', unit: 'cell', price: 4, model: 'space/cargo_fuel', bulk: 0.25, desc: 'Hydrogen fuel cells. Every jump burns them; a fleet without fuel sits still.' },
  missiles: { name: 'MISSILES', unit: 'rd', price: 26, model: 'space/missile', bulk: 0.5, desc: 'Seeker missiles for the launch pods. Loaded into the ships before a fight.' },
  parts: { name: 'PARTS', unit: 'crate', price: 32, model: 'space/cargo_parts', bulk: 1, desc: 'Machine parts: repairs, claim beacons on the fields you take, and new hulls laid down at home.' },
  salvage: { name: 'SALVAGE', unit: 't', price: 14, model: 'space/cargo_salvage', bulk: 1, desc: 'Torn plate and wreckage hauled out of a battle. The Guild buys it by the tonne.' },
};
