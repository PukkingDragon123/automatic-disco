// SHIP TYCOON v8: what each of the eight is good at aboard (pure data). Skills 0..5 per job line; two traits each that
// change the ship's numbers (the tycoon reads `TRAIT[t].k`); and where the lockdown traps each of them (the room that
// has to be opened before they can work again). Solano and Kowalczyk are in the lab with UNIT 07 when it hits.
import type { CrewId } from './roster';
import type { RoomId } from '../base/layout';

/** the job lines a room's output follows */
export type Skill = 'sci' | 'eng' | 'med' | 'cook' | 'pilot' | 'sec';
export const SKILL_NAME: Record<Skill, string> = { sci: 'SCIENCE', eng: 'ENGINEERING', med: 'MEDICINE', cook: 'GALLEY', pilot: 'FLIGHT', sec: 'SECURITY' };
export const SKILL_SHORT: Record<Skill, string> = { sci: 'SCI', eng: 'ENG', med: 'MED', cook: 'COOK', pilot: 'FLT', sec: 'SEC' };

export type TraitId = 'workaholic' | 'mentor' | 'steady' | 'oldhand' | 'mechanic' | 'hothead' | 'ace' | 'restless' | 'calm' | 'healer' | 'greenthumb' | 'curious' | 'cook' | 'thrifty' | 'firefighter' | 'stoic';
export interface Trait {
  name: string; desc: string;
  /** what it changes: output multiplier in the room they work, repair speed, event response speed, morale drift */
  k: { out?: number; repair?: number; respond?: number; mood?: number; room?: number; food?: number; o2?: number };
}
export const TRAIT: Record<TraitId, Trait> = {
  workaholic: { name: 'WORKAHOLIC', desc: 'Works through the night: +20% output where she works, but wears the crew\'s morale.', k: { out: 0.2, mood: -0.05 } },
  mentor: { name: 'MENTOR', desc: 'Teaches as she goes: everyone in her room works 10% better.', k: { room: 0.1 } },
  steady: { name: 'STEADY HAND', desc: 'Never rushes, never panics: answers alarms 30% faster.', k: { respond: 0.3 } },
  oldhand: { name: 'OLD HAND', desc: 'Thirty winters of supply runs: the crew settles when he is about (+morale).', k: { mood: 0.08 } },
  mechanic: { name: 'MECHANIC', desc: 'Patch fixes things twice as fast as anyone else aboard.', k: { repair: 1.0 } },
  hothead: { name: 'HOT-HEADED', desc: 'Loud when things break. Morale dips a little.', k: { mood: -0.03 } },
  ace: { name: 'ACE', desc: 'The best pilot in the program: +25% from the bridge.', k: { out: 0.25 } },
  restless: { name: 'RESTLESS', desc: 'Hates sitting still: answers alarms 20% faster.', k: { respond: 0.2 } },
  calm: { name: 'CALM', desc: 'Keeps a cool head: the crew\'s morale holds better.', k: { mood: 0.06 } },
  healer: { name: 'HEALER', desc: 'The medbay lifts morale twice as much with her in it.', k: { out: 0.3 } },
  greenthumb: { name: 'GREEN THUMB', desc: 'Plants thrive near her: +O2 and +food where she works.', k: { o2: 0.3, food: 0.3 } },
  curious: { name: 'CURIOUS', desc: 'Pokes at everything: +10% data where she works.', k: { out: 0.1 } },
  cook: { name: 'MASTER COOK', desc: 'Bene\'s galley feeds more with less: +30% food.', k: { food: 0.3 } },
  thrifty: { name: 'THRIFTY', desc: 'Counts every ration: the crew eats 15% less.', k: { food: 0.15 } },
  firefighter: { name: 'FIREFIGHTER', desc: 'Trained for fires and breaches: answers them twice as fast.', k: { respond: 1.0 } },
  stoic: { name: 'STOIC', desc: 'Says little, keeps going: morale steadier.', k: { mood: 0.04 } },
};

export interface CrewSkills { skills: Record<Skill, number>; traits: [TraitId, TraitId]; best: Skill }
const S = (sci: number, eng: number, med: number, cook: number, pilot: number, sec: number) => ({ sci, eng, med, cook, pilot, sec });
export const CREW_SKILLS: Record<CrewId, CrewSkills> = {
  solano: { skills: S(5, 3, 1, 0, 0, 0), traits: ['workaholic', 'mentor'], best: 'sci' },
  quintero: { skills: S(1, 1, 0, 1, 4, 3), traits: ['steady', 'oldhand'], best: 'pilot' },
  kowalczyk: { skills: S(1, 5, 0, 0, 1, 1), traits: ['mechanic', 'hothead'], best: 'eng' },
  castellanos: { skills: S(0, 2, 0, 0, 5, 1), traits: ['ace', 'restless'], best: 'pilot' },
  baptiste: { skills: S(2, 0, 5, 1, 0, 0), traits: ['calm', 'healer'], best: 'med' },
  mamani: { skills: S(4, 0, 1, 2, 0, 0), traits: ['greenthumb', 'curious'], best: 'sci' },
  araujo: { skills: S(0, 1, 0, 5, 0, 1), traits: ['cook', 'thrifty'], best: 'cook' },
  kristiansen: { skills: S(0, 2, 1, 0, 1, 5), traits: ['firefighter', 'stoic'], best: 'sec' },
};

/** where the lockdown traps each of them (null = in the lab with UNIT 07 when the bulkheads come down) */
export const TRAPPED_IN: Record<CrewId, RoomId | null> = {
  solano: null, kowalczyk: null,
  quintero: 'bridge', castellanos: 'bridge',
  mamani: 'workshop', kristiansen: 'workshop',
  baptiste: 'medbay', araujo: 'mess',
};
