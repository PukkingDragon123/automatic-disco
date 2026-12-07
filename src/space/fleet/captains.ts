// The sector's people the fleet talks to: merchant captains, the station masters and a Red Thirteen voice. Each is a
// person on the shared human rig (src/limbo/human), registered here so the trade screen and the contact panel can show
// their portrait (portrait(id): a render of their own model, never a drawn face). Pure data plus registration.
import type { Appearance } from '../../limbo/entities/humanRig';
import { registerHuman, type HumanDef } from '../../limbo/human/types';
import type { Faction } from './data';

const A = (a: Record<string, unknown>) => a as unknown as Appearance;
export interface Captain extends HumanDef { faction: Faction; title: string; line: string; raid: string }

const KESS = 0xc08a2a, KESS_D = 0x5a3a10, HAL = 0x34508c, HAL_D = 0x1e2a5a, GUILD = 0xd8d0b8, GUILD_R = 0x8c2920, RUST = 0x5a2a1a;
const people: Captain[] = [
  {
    id: 'cap_brennan', name: 'Oda Brennan', short: 'Brennan', faction: 'kessler', title: 'MASTER, KESSLER HAULER',
    line: 'Ore, carbon, parts. Fair weight, fair coin. You look like you dig.', raid: 'You\'ll hang for this, rock-rat.',
    app: A({ skin: 0xe0b8a0, hair: 0x8a7a6a, hairStyle: 'short', face: 2, build: 'stocky', height: 0.95, bodyShape: 0.7, eyeColor: 0x506070, facialHair: 'none', freckles: 0.3, scars: 1, age: 0.6, jaw: 3, eyeShape: 1, brows: 2, nose: 3, mouth: 2, ears: 1 }),
    outfit: { torso: { tex: 'c_uniform', item: 'coverall', color: KESS, sleeve: 'long' }, legs: { tex: 'c_uniform', item: 'coverall', color: KESS }, legsKind: 'pants', feet: { tex: 'c_shoes_boot', color: 0x262320 } },
    ov: {}, gear: ['nameTape', 'patchL', 'earDefenders'], scale: 1, dept_col: [196, 140, 48],
  },
  {
    id: 'cap_okafor', name: 'Tunde Okafor', short: 'Okafor', faction: 'kessler', title: 'MASTER, KESSLER HAULER',
    line: 'Combine rates are posted. Haggle with the board, not with me.', raid: 'Mayday, mayday: Combine hull under fire!',
    app: A({ skin: 0x6a4430, hair: 0x1a1412, hairStyle: 'short', face: 3, build: 'broad', height: 1.05, bodyShape: 0.2, eyeColor: 0x2a1a10, facialHair: 'beard', freckles: 0, scars: 0, age: 0.5, jaw: 4, eyeShape: 2, brows: 1, nose: 2, mouth: 3, ears: 2 }),
    outfit: { torso: { tex: 'c_uniform', item: 'coverall', color: KESS_D, sleeve: 'long' }, legs: { tex: 'c_uniform', item: 'coverall', color: KESS_D }, legsKind: 'pants', feet: { tex: 'c_shoes_boot', color: 0x262320 } },
    ov: {}, gear: ['nameTape', 'toolBelt'], scale: 1.02, dept_col: [196, 140, 48],
  },
  {
    id: 'cap_lindqvist', name: 'Saga Lindqvist', short: 'Lindqvist', faction: 'halcyon', title: 'CAPTAIN, HALCYON TANKER',
    line: 'Ice in, fuel out. We keep the sector wet. What do you need?', raid: 'Halcyon tanker under attack, venting tanks!',
    app: A({ skin: 0xf0d0bc, hair: 0xe8d8a8, hairStyle: 'ponytail', face: 1, build: 'slim', height: 1.0, bodyShape: 0.85, eyeColor: 0x6a90b0, facialHair: 'none', freckles: 0.5, scars: 0, age: 0.35, jaw: 1, eyeShape: 0, brows: 0, nose: 1, mouth: 1, ears: 0 }),
    outfit: { torso: { tex: 'c_shirt_button', color: 0xd8dcd6, sleeve: 'long' }, torsoOuter: { tex: 'c_jacket', color: HAL, sleeve: 'long' }, legs: { tex: 'c_slacks', color: HAL_D }, legsKind: 'pants', feet: { tex: 'c_shoes_boot', color: 0x262320 } },
    ov: {}, gear: ['nameTape', 'earpiece', 'patchL'], scale: 1, dept_col: [90, 134, 208],
  },
  {
    id: 'cap_haddad', name: 'Rami Haddad', short: 'Haddad', faction: 'halcyon', title: 'CAPTAIN, HALCYON TANKER',
    line: 'Fuel by the cell, ice by the tonne. Mind the boom when you dock.', raid: 'Pirates! No... UNAA colours? Why?',
    app: A({ skin: 0xc09070, hair: 0x2a2018, hairStyle: 'receding', face: 4, build: 'heavy', height: 1.0, bodyShape: 0.1, eyeColor: 0x3a2a1a, facialHair: 'moustache', freckles: 0, scars: 0, age: 0.7, jaw: 2, eyeShape: 3, brows: 2, nose: 4, mouth: 2, ears: 1 }),
    outfit: { torso: { tex: 'c_uniform', color: HAL_D, sleeve: 'long' }, legs: { tex: 'c_slacks', color: 0x34383c }, legsKind: 'pants', feet: { tex: 'c_shoes', color: 0x1e1c1c } },
    ov: {}, gear: ['nameTape', 'readers', 'clipboard'], scale: 1, dept_col: [90, 134, 208],
  },
  {
    id: 'cap_vey', name: 'Juno Vey', short: 'Vey', faction: 'guild', title: 'FREE TRADER, CLIPPER',
    line: 'Missiles, parts, a little of everything. Salvage? I\'ll take it off your hands.', raid: 'Guild clipper running hot, all hands brace!',
    app: A({ skin: 0x8a5a40, hair: 0x3a1a1a, hairStyle: 'undercut', face: 2, build: 'wiry', height: 0.97, bodyShape: 0.75, eyeColor: 0x4a2a18, facialHair: 'none', freckles: 0.1, scars: 1, age: 0.3, jaw: 2, eyeShape: 1, brows: 1, nose: 2, mouth: 3, ears: 1 }),
    outfit: { torso: { tex: 'c_shirt_button', color: GUILD, sleeve: 'short' }, torsoOuter: { tex: 'c_jacket_leather', color: GUILD_R, sleeve: 'long' }, legs: { tex: 'c_slacks', color: 0x2a2a2a }, legsKind: 'pants', feet: { tex: 'c_shoes_boot', color: 0x262320 } },
    ov: {}, gear: ['aviators', 'headsetNeck'], scale: 1, dept_col: [216, 80, 58],
  },
  // station masters
  {
    id: 'stm_kestrel', name: 'Ilse Marr', short: 'Marr', faction: 'kessler', title: 'DOCKMASTER, KESTREL STATION',
    line: 'Kestrel buys ore and carbon at the board price. The yard builds hulls for coin.', raid: '',
    app: A({ skin: 0xe8c4ac, hair: 0x5a3a28, hairStyle: 'bun', face: 3, build: 'slim', height: 0.98, bodyShape: 0.9, eyeColor: 0x4a6a40, facialHair: 'none', freckles: 0.2, scars: 0, age: 0.55, jaw: 2, eyeShape: 2, brows: 2, nose: 2, mouth: 1, ears: 0 }),
    outfit: { torso: { tex: 'c_shirt_button', color: 0xd0c8b0, sleeve: 'long' }, torsoOuter: { tex: 'c_vest_hiviz', color: 0xe0a83a, sleeve: 'none' }, legs: { tex: 'c_slacks', color: 0x34383c }, legsKind: 'pants', feet: { tex: 'c_shoes_boot', color: 0x262320 } },
    ov: { glasses: { kind: 'rect', col: [40, 34, 32], thick: 1 } }, gear: ['nameTape', 'clipboard', 'earpiece'], scale: 1, dept_col: [196, 140, 48],
  },
  {
    id: 'stm_halcyon', name: 'Dov Abrams', short: 'Abrams', faction: 'halcyon', title: 'DEPOT CHIEF, HALCYON DEPOT',
    line: 'Bring ice. We pay in coin or in fuel, your choice.', raid: '',
    app: A({ skin: 0xd8a882, hair: 0x6a6a6a, hairStyle: 'short', face: 1, build: 'broad', height: 1.04, bodyShape: 0.2, eyeColor: 0x405060, facialHair: 'stubble', freckles: 0, scars: 0, age: 0.65, jaw: 3, eyeShape: 1, brows: 1, nose: 3, mouth: 2, ears: 2 }),
    outfit: { torso: { tex: 'c_uniform', item: 'coverall', color: HAL, sleeve: 'long' }, legs: { tex: 'c_uniform', item: 'coverall', color: HAL }, legsKind: 'pants', feet: { tex: 'c_shoes_boot', color: 0x262320 } },
    ov: {}, gear: ['nameTape', 'patchL', 'wristComp'], scale: 1.02, dept_col: [90, 134, 208],
  },
  {
    id: 'stm_tallis', name: 'Mother Tallis', short: 'Tallis', faction: 'guild', title: 'PORT WARDEN, FREEPORT TALLIS',
    line: 'Free port, free prices. Sell me wreckage; buy my missiles. The yard is open.', raid: '',
    app: A({ skin: 0xb07a58, hair: 0xd8d4cc, hairStyle: 'afro', face: 4, build: 'heavy', height: 0.95, bodyShape: 0.6, eyeColor: 0x3a2a1a, facialHair: 'none', freckles: 0, scars: 0, age: 0.85, jaw: 2, eyeShape: 3, brows: 2, nose: 3, mouth: 2, ears: 1 }),
    outfit: { torso: { tex: 'c_sweater', color: GUILD_R, sleeve: 'long' }, legs: { tex: 'c_slacks', color: 0x2a2420 }, legsKind: 'pants', feet: { tex: 'c_shoes_boot', color: 0x262320 } },
    ov: {}, gear: ['readers', 'lanyard'], scale: 1, dept_col: [216, 80, 58],
  },
  {
    id: 'pir_red', name: 'Captain Red', short: 'Red', faction: 'pirate', title: 'RED THIRTEEN',
    line: 'Cargo, coin, or your hull. Choose quick.', raid: '',
    app: A({ skin: 0xd09878, hair: 0x8a2a18, hairStyle: 'spiky', face: 2, build: 'wiry', height: 1.0, bodyShape: 0.4, eyeColor: 0x2a2a2a, facialHair: 'stubble', freckles: 0.4, scars: 2, age: 0.4, jaw: 4, eyeShape: 1, brows: 0, nose: 4, mouth: 3, ears: 1 }),
    outfit: { torso: { tex: 'c_shirt_button', color: 0x2a2420, sleeve: 'short' }, torsoOuter: { tex: 'c_jacket_leather', color: RUST, sleeve: 'long' }, legs: { tex: 'c_slacks', color: 0x1e1c1c }, legsKind: 'pants', feet: { tex: 'c_shoes_boot', color: 0x1e1c1c } },
    ov: {}, gear: ['tacVest', 'holster', 'goggles'], scale: 1.02, dept_col: [216, 80, 58],
  },
];
export const CAPTAINS: Record<string, Captain> = Object.fromEntries(people.map((p) => [p.id, p]));
export const MERCHANT_CAPTAINS: Record<Faction, string[]> = { kessler: ['cap_brennan', 'cap_okafor'], halcyon: ['cap_lindqvist', 'cap_haddad'], guild: ['cap_vey'], unaa: [], pirate: ['pir_red'] };
export const STATION_MASTER: Partial<Record<Faction, string>> = { kessler: 'stm_kestrel', halcyon: 'stm_halcyon', guild: 'stm_tallis' };
let done = false;
export function registerCaptains() { if (done) return; done = true; for (const p of people) registerHuman(p); }
