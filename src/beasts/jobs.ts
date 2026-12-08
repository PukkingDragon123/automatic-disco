// BEASTS (V9 2.3): body -> job. Fixed body tags score each job (hands and extra arms assemble, a gut and extra rumps
// make fertilizer, long legs haul fast, a broad back carries more, horns mine and fight, claws dig, an organ makes
// its product); life/cyber/roles.ts workerProfile adds what the body's size and the fitted cyber parts are worth
// toward the same skills. The best job a beast's neural tier allows is auto-assigned; the player may pick any job
// that scores at least 1. Each job carries its rogue episode and its overjoyed bonus (the archetype table).
import { workerProfile } from '../life/cyber/roles';
import type { Skill } from '../life/cyber/catalog';
import type { Tag } from './genome';
import type { Body } from './pheno';
import type { Design } from '../life/design';

export const JOBS = ['hauler', 'miner', 'assembler', 'fertilizer', 'wool', 'silk', 'oil', 'crusher', 'guard', 'scout'] as const;
export type JobId = (typeof JOBS)[number];

export type RogueKind = 'foul' | 'wreck' | 'stampede' | 'undermine' | 'squeal' | 'web' | 'burst' | 'eatCrates' | 'berserk' | 'hunt';
export interface JobInfo {
  name: string;
  /** the neural tier it needs (N0 passive producers, N1 simple jobs, N2 machines and fighting) */
  tier: number;
  /** the workerProfile skill it draws on (producers: none) */
  skill?: Skill;
  /** what it does, at the archetype's rate */
  does: string;
  rogue: { kind: RogueKind; text: string };
  /** overjoyed: what it gives, for how long (s; 0 instant), and the work multiplier while it lasts */
  joy: { text: string; dur: number; mul: number };
}
export const JOB: Record<JobId, JobInfo> = {
  hauler: { name: 'HAULER', tier: 1, skill: 'haul', does: 'hauls 30 items at 6 m/s', rogue: { kind: 'stampede', text: 'stampede: drops its load, knocks stacks over' }, joy: { text: '+50% speed', dur: 120, mul: 1.5 } },
  miner: { name: 'MINER', tier: 1, skill: 'dig', does: 'mines 1 ore / 6 s', rogue: { kind: 'undermine', text: 'digs under a wall (-40% HP)' }, joy: { text: '+1 crystal', dur: 0, mul: 1 } },
  assembler: { name: 'ASSEMBLER', tier: 2, skill: 'operate', does: 'runs an assembler or manufacturer +50%', rogue: { kind: 'wreck', text: 'Wrecker: unbolts a machine (parts drop)' }, joy: { text: '2x speed for 90 s', dur: 90, mul: 2 } },
  fertilizer: { name: 'FERTILIZER', tier: 0, does: 'drops 1 dung / 40 s', rogue: { kind: 'foul', text: 'fouls its room: machines -50% until cleaned' }, joy: { text: '3x dung for 2 min', dur: 120, mul: 3 } },
  wool: { name: 'WOOL', tier: 0, does: 'grows 4 wool / 3 min (cloth, paper)', rogue: { kind: 'squeal', text: 'panic squeal: -15 mood within 15 m' }, joy: { text: 'double coat (8 wool a clip)', dur: 180, mul: 1 } },
  silk: { name: 'SILK', tier: 1, does: 'spins 1 silk / min', rogue: { kind: 'web', text: 'webs a door shut' }, joy: { text: '5x silk', dur: 120, mul: 5 } },
  oil: { name: 'OIL', tier: 0, does: 'sweats 1 oil / 90 s (plastic, rubber)', rogue: { kind: 'burst', text: 'bursts a pen wall, wanders' }, joy: { text: '3x oil', dur: 120, mul: 3 } },
  crusher: { name: 'CRUSHER', tier: 1, does: '1 crushed ore -> 2 iron pellets / 30 s', rogue: { kind: 'eatCrates', text: 'eats crate plates (they come out as pellets)' }, joy: { text: 'copper pellets too', dur: 120, mul: 1 } },
  guard: { name: 'GUARD', tier: 2, skill: 'guard', does: 'holds a door, 3x HP', rogue: { kind: 'berserk', text: 'berserk: charges a beast or the robot for 45 s' }, joy: { text: 'guards +25% damage', dur: 120, mul: 1.25 } },
  scout: { name: 'SCOUT', tier: 2, skill: 'scout', does: '60 m patrol, hauls in carcasses', rogue: { kind: 'hunt', text: 'hunts the herd: attacks a penned grazer' }, joy: { text: 'brings in a capturable beast', dur: 0, mul: 1 } },
};

/** what each body tag is worth toward each job (per tag count) */
const TAG_JOB: Partial<Record<Tag, Partial<Record<JobId, number>>>> = {
  hands: { assembler: 3 }, extraArms: { assembler: 2 }, gut: { fertilizer: 2 }, extraRump: { fertilizer: 2.5 },
  longLegs: { hauler: 2.5 }, runner: { scout: 2, hauler: 0.5 }, broadBack: { hauler: 3 }, pillar: { hauler: 1, guard: 0.5 },
  horn: { miner: 1.5, guard: 2 }, claws: { miner: 3 }, shell: { guard: 3.5 }, plates: { guard: 1.5 },
  crushJaw: { crusher: 2, guard: 1 }, fangs: { guard: 1, scout: 1 }, keenEyes: { scout: 1.5, guard: 0.5 }, bigEars: { scout: 2.5 }, ears: { scout: 0.5 }, wings: { scout: 1.5 },
  silk: { silk: 4 }, oil: { oil: 4 }, gizzard: { crusher: 4 }, fleece: { wool: 4 }, wool: { wool: 0.5 },
};
/** how much of workerProfile's skill (body size, fitted parts) counts toward a job */
const PROFILE_K = 0.3;

export type JobScores = Record<JobId, number>;
/** a body's job scores (with the cyber parts fitted in `design.fit`) */
export function jobScores(body: Body, design: Design): JobScores {
  const sc = Object.fromEntries(JOBS.map((j) => [j, 0])) as JobScores;
  for (const [t, n] of body.tags) { const w = TAG_JOB[t]; if (w) for (const j in w) sc[j as JobId] += (w[j as JobId] ?? 0) * n; }
  // extra arms on a body with hands: the second pair holds what the first works on
  if (body.tags.has('hands') && body.tags.has('extraArms')) sc.assembler += 2;
  const prof = workerProfile(design);
  for (const j of JOBS) { const s = JOB[j].skill; if (s) sc[j] += prof.skills[s] * PROFILE_K; }
  for (const j of JOBS) sc[j] = Math.round(sc[j] * 10) / 10;
  return sc;
}
/** the best job (ties: list order) among those the tier allows and that score at least 1; null if none */
export function bestJob(sc: JobScores, tier = 9): JobId | null {
  let best: JobId | null = null;
  for (const j of JOBS) if (JOB[j].tier <= tier && sc[j] >= 1 && (!best || sc[j] > sc[best])) best = j;
  return best;
}
/** the jobs a player may tick for this beast (score >= 1 and its tier allows) */
// (any N2 mind may mind a machine: the Cortex Chip is what runs it, hands only make it faster; V9 1 "N2 beast runs a
// machine" at 1:20 comes before the Deepwood's Knuckler is likely caught)
export const allowedJobs = (sc: JobScores, tier: number) => JOBS.filter((j) => (sc[j] >= 1 || (j === 'assembler' && tier >= 2)) && JOB[j].tier <= tier);
/** how many jobs a neural tier runs at once (N0 one passive producer, N1 1, N2 2, N3 3, N4 3) */
export const jobSlots = (tier: number) => [1, 1, 2, 3, 3][Math.max(0, Math.min(4, tier))];
