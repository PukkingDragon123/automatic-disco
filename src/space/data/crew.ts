// What each of the eight is worth on the rock (pure data): the asteroid base's six work stats (1..5), two traits each
// that change the base sim's numbers, a one-line pitch for the crew pick card and a portrait accent. The roster itself
// (names, faces, bodies, voices) is src/space/crew/roster.ts; the old ship's skills (crew/skills.ts) are the source
// these were set from.
import type { CrewId } from '../crew/roster';

export type Stat = 'dig' | 'build' | 'tech' | 'grow' | 'med' | 'fit';
export const STATS: Stat[] = ['dig', 'build', 'tech', 'grow', 'med', 'fit'];
export const STAT_NAME: Record<Stat, string> = { dig: 'DIGGING', build: 'BUILDING', tech: 'TECH', grow: 'GROWING', med: 'MEDICINE', fit: 'FITNESS' };
export const STAT_SHORT: Record<Stat, string> = { dig: 'DIG', build: 'BLD', tech: 'TEC', grow: 'GRO', med: 'MED', fit: 'FIT' };
export const STAT_DESC: Record<Stat, string> = {
  dig: 'How fast they break rock, ice and carbon.',
  build: 'How fast they raise machines, rooms and decks.',
  tech: 'Research at the lab bench and drone assembly.',
  grow: 'Tending hydroponics: more food per rack.',
  med: 'Treating the hurt in the medbay (and themselves).',
  fit: 'Walking speed, and how long they last without air.',
};

export type TraitId = 'workaholic' | 'mentor' | 'steady' | 'oldhand' | 'mechanic' | 'hothead' | 'ace' | 'restless' | 'calm' | 'healer'
  | 'greenthumb' | 'curious' | 'cook' | 'thrifty' | 'firefighter' | 'stoic';
export interface TraitK {
  /** work speed on everything */ work?: number;
  /** build speed */ build?: number;
  /** dig speed */ dig?: number;
  /** research speed */ research?: number;
  /** food from racks they tend */ grow?: number;
  /** air they breathe (negative = less) */ breath?: number;
  /** food they eat (negative = less) */ eat?: number;
  /** how fast they tire (negative = slower) */ tire?: number;
  /** morale drift for everyone (per minute) */ crewMood?: number;
  /** own morale drift (per minute) */ mood?: number;
  /** healing they give and get */ heal?: number;
  /** walk speed */ walk?: number;
}
export interface Trait { name: string; desc: string; good: boolean; k: TraitK }
export const TRAIT: Record<TraitId, Trait> = {
  workaholic: { name: 'WORKAHOLIC', good: true, desc: '+20% work speed, tires 25% faster.', k: { work: 0.2, tire: 0.25 } },
  mentor: { name: 'MENTOR', good: true, desc: '+30% research at the lab bench.', k: { research: 0.3 } },
  steady: { name: 'STEADY HAND', good: true, desc: '+20% build speed.', k: { build: 0.2 } },
  oldhand: { name: 'OLD HAND', good: true, desc: 'The crew settles when he is about: +2 morale a minute for all.', k: { crewMood: 2 } },
  mechanic: { name: 'MECHANIC', good: true, desc: 'Builds twice as fast as anyone else.', k: { build: 1.0 } },
  hothead: { name: 'HOT-HEADED', good: false, desc: 'Loses morale fast when things go wrong.', k: { mood: -1.5 } },
  ace: { name: 'ACE', good: true, desc: '+25% walk speed (and the best pilot alive).', k: { walk: 0.25 } },
  restless: { name: 'RESTLESS', good: false, desc: 'Tires 15% faster.', k: { tire: 0.15 } },
  calm: { name: 'CALM', good: true, desc: 'Breathes 20% less air.', k: { breath: -0.2 } },
  healer: { name: 'HEALER', good: true, desc: 'Heals twice as fast, and heals others.', k: { heal: 1.0 } },
  greenthumb: { name: 'GREEN THUMB', good: true, desc: '+40% food from the racks she tends.', k: { grow: 0.4 } },
  curious: { name: 'CURIOUS', good: true, desc: '+20% research.', k: { research: 0.2 } },
  cook: { name: 'MASTER COOK', good: true, desc: 'Meals go further: the whole crew eats 10% less.', k: { eat: -0.1 } },
  thrifty: { name: 'THRIFTY', good: true, desc: 'Eats 25% less.', k: { eat: -0.25 } },
  firefighter: { name: 'TOUGH', good: true, desc: '+30% dig speed: she hits rock like a door.', k: { dig: 0.3 } },
  stoic: { name: 'STOIC', good: true, desc: 'Morale never drops below 40.', k: { mood: 0.5 } },
};

export interface CrewSheet { stats: Record<Stat, number>; traits: [TraitId, TraitId]; pitch: string; accent: string }
const S = (dig: number, build: number, tech: number, grow: number, med: number, fit: number) => ({ dig, build, tech, grow, med, fit });
export const CREW_SHEET: Record<CrewId, CrewSheet> = {
  solano: { stats: S(1, 2, 5, 2, 2, 2), traits: ['workaholic', 'mentor'], accent: '#4680a8', pitch: 'Built UNIT 07. Research and drone assembly, fast.' },
  quintero: { stats: S(2, 3, 2, 1, 1, 3), traits: ['steady', 'oldhand'], accent: '#c4a048', pitch: 'Thirty winters of supply runs. Keeps everyone steady.' },
  kowalczyk: { stats: S(3, 5, 3, 1, 1, 4), traits: ['mechanic', 'hothead'], accent: '#cc7030', pitch: 'Raises a machine before you finish asking.' },
  castellanos: { stats: S(3, 2, 3, 1, 1, 5), traits: ['ace', 'restless'], accent: '#608c68', pitch: 'Fastest on her feet. Hates sitting still.' },
  baptiste: { stats: S(1, 1, 2, 2, 5, 2), traits: ['calm', 'healer'], accent: '#b04840', pitch: 'The medic. Calm air, steady hands.' },
  mamani: { stats: S(2, 1, 3, 5, 2, 3), traits: ['greenthumb', 'curious'], accent: '#5a9a6a', pitch: 'Grows food in anything. Even regolith.' },
  araujo: { stats: S(2, 2, 1, 3, 1, 3), traits: ['cook', 'thrifty'], accent: '#968060', pitch: 'Makes a ration last. Feeds the whole crew for less.' },
  kristiansen: { stats: S(5, 3, 1, 1, 2, 4), traits: ['firefighter', 'stoic'], accent: '#787888', pitch: 'Digs like a drill. Never rattled.' },
};
