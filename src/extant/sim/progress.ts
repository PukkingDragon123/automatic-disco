// EXTANT meta progression (DESIGN.md 12): quests earn Evolution Points; EP buy skill-tree nodes per lineage (species);
// nodes change genome traits and visible parts. The run reports facts as events (`QuestLog.note`) and quests check
// them. Meta state (EP, nodes, quests, the lineage carried into the next run) persists in localStorage extant.meta1.
import { clamp01 } from '../../core/rand';
import type { Genome } from './genome';
import type { Verdict } from './century';

// ------------------------------------------------------------------------------------------------ quests
export interface RunFacts {
  kills: { mass: number; self: number; night: boolean; sp: string }[];
  chunks: number; scavenged: number; juveniles: number; hybrids: number; dominance: number; crossings: number;
  dryDone: number; den: boolean; group: number; established: boolean; apexEscape: boolean; marks: [number, number][];
  answered: number; elder: boolean; stripped: number;
}
export const freshFacts = (): RunFacts => ({ kills: [], chunks: 0, scavenged: 0, juveniles: 0, hybrids: 0, dominance: 0, crossings: 0, dryDone: 0, den: false, group: 0, established: false, apexEscape: false, marks: [], answered: 0, elder: false, stripped: 0 });
export interface Quest { id: string; name: string; text: string; ep: number; done: (f: RunFacts) => boolean }
const far = (m: [number, number][]) => { let n = 0; for (let i = 0; i < m.length; i++) if (m.slice(0, i).every((p) => Math.hypot(p[0] - m[i][0], p[1] - m[i][1]) > 60)) n++; return n; };
export const QUESTS: Quest[] = [
  { id: 'meal', name: 'First meal', text: 'Swallow five mouthfuls of food.', ep: 1, done: (f) => f.chunks >= 5 },
  { id: 'biggame', name: 'Big game', text: 'Bring down prey heavier than you.', ep: 3, done: (f) => f.kills.some((k) => k.mass > k.self) },
  { id: 'clutch', name: 'Next generation', text: 'Raise a clutch to juvenile.', ep: 3, done: (f) => f.juveniles >= 1 },
  { id: 'river', name: 'River crossing', text: 'Lead the herd across the river (3 followers).', ep: 2, done: (f) => f.crossings >= 1 },
  { id: 'cross', name: 'New blood', text: 'Cross-breed with another species.', ep: 4, done: (f) => f.hybrids >= 1 },
  { id: 'dry', name: 'Dry season', text: 'Survive a whole dry season.', ep: 2, done: (f) => f.dryDone >= 1 },
  { id: 'dominance', name: 'Dominance', text: 'Win a dominance fight.', ep: 2, done: (f) => f.dominance >= 1 },
  { id: 'scavenge', name: 'Free lunch', text: 'Feed on a carcass you did not kill.', ep: 1, done: (f) => f.scavenged >= 1 },
  { id: 'den', name: 'Home ground', text: 'Claim a nest or den site.', ep: 1, done: (f) => f.den },
  { id: 'eight', name: 'Clan', text: 'Grow your group to eight.', ep: 2, done: (f) => f.group >= 8 },
  { id: 'established', name: 'Established', text: 'Establish the species (12 alive, 2 generations, den, food).', ep: 5, done: (f) => f.established },
  { id: 'apex', name: 'Outrun the Kharvos', text: 'Be hunted by the Kharvos and live.', ep: 2, done: (f) => f.apexEscape },
  { id: 'marks', name: 'Scent lines', text: 'Leave scat at three places 60 m apart.', ep: 1, done: (f) => far(f.marks) >= 3 },
  { id: 'call', name: 'Rally', text: 'Have three of the group answer a contact call.', ep: 1, done: (f) => f.answered >= 3 },
  { id: 'elder', name: 'Long life', text: 'Live to be an elder.', ep: 3, done: (f) => f.elder },
  { id: 'night', name: 'Night hunter', text: 'Make a kill at night.', ep: 2, done: (f) => f.kills.some((k) => k.night) },
];

// ------------------------------------------------------------------------------------------------ skill tree
export type Branch = 'Body' | 'Weapons' | 'Senses' | 'Metabolism' | 'Social' | 'Brood';
export const BRANCHES: Branch[] = ['Body', 'Weapons', 'Senses', 'Metabolism', 'Social', 'Brood'];
export interface SkillNode { id: string; branch: Branch; tier: number; name: string; text: string; cost: number; quest?: string; fx: Record<string, number> }
const N = (branch: Branch, tier: number, id: string, name: string, text: string, fx: Record<string, number>, quest?: string): SkillNode => ({ id, branch, tier, name, text, cost: tier, quest, fx });
export const SKILLS: SkillNode[] = [
  N('Body', 1, 'bones', 'Dense bones', 'Armour +', { armour: 0.06 }),
  N('Body', 2, 'stride', 'Long stride', 'Speed +', { speed: 0.07 }),
  N('Body', 3, 'frame', 'Heavier frame', 'Size +', { size: 0.08 }),
  N('Body', 4, 'plates', 'Osteoderm plates', 'Bone plates along the back. Armour ++', { part_plates: 0.5, armour: 0.08 }, 'biggame'),
  N('Body', 5, 'giant', 'Gigantism', 'Size ++', { size: 0.14 }, 'established'),
  N('Weapons', 1, 'teeth', 'Serrated teeth', 'Bite +', { bite: 0.07 }),
  N('Weapons', 2, 'sickle', 'Sickle claw', 'A killing claw on each foot.', { part_sickle: 0.5 }),
  N('Weapons', 3, 'horns', 'Brow horns', 'Horns for charges and display.', { part_horns: 0.5 }, 'dominance'),
  N('Weapons', 4, 'club', 'Tail club', 'A bone club on the tail.', { part_club: 0.6 }, 'biggame'),
  N('Weapons', 5, 'crush', 'Crushing bite', 'Bite ++', { bite: 0.14 }, 'biggame'),
  N('Senses', 1, 'nose', 'Keen nose', 'Smell range +', { senses: 0.06 }),
  N('Senses', 2, 'nighteye', 'Night eyes', 'Sees further in the dark.', { senses: 0.05, nightsight: 1 }),
  N('Senses', 3, 'ears', 'Long ears', 'Hearing +', { senses: 0.06 }),
  N('Senses', 4, 'crest', 'Display crest', 'A bright crest: courtship and threat.', { part_crest: 0.5, social: 0.05 }),
  N('Senses', 5, 'sentinel', 'Sentinel', 'The group hears alarms from twice as far.', { senses: 0.08 }, 'apex'),
  N('Metabolism', 1, 'irongut', 'Iron gut', 'Rotten meat poisons less.', { diet: 0.06, immune: 0.04 }),
  N('Metabolism', 2, 'broad', 'Broad diet', 'Digests more kinds of food well.', { diet: 0.1 }),
  N('Metabolism', 3, 'fat', 'Fat reserves', 'Burns energy slower.', { metab: -0.07 }),
  N('Metabolism', 4, 'heat', 'Heat tolerance', 'Thirst and heat hurt less.', { heat: 0.12 }, 'dry'),
  N('Metabolism', 5, 'hide', 'Thick hide', 'Cold hurts less. Armour +', { cold: 0.12, armour: 0.03 }),
  N('Social', 1, 'groom', 'Grooming bonds', 'Bonds grow faster.', { social: 0.08 }),
  N('Social', 2, 'tactics', 'Pack tactics', 'The group flanks your target.', { social: 0.05, tactics: 1 }),
  N('Social', 3, 'voice', 'Carrying voice', 'Calls carry further.', { social: 0.04, voice: 1 }, 'call'),
  N('Social', 4, 'alliance', 'Alliance', 'Other species tolerate you more.', { social: 0.06, ally: 1 }, 'cross'),
  N('Social', 5, 'alpha', 'Alpha', 'Challengers back down more often.', { social: 0.08 }, 'dominance'),
  N('Brood', 1, 'clutch', 'Larger clutch', 'Fertility +', { fertility: 0.08 }),
  N('Brood', 2, 'nest', 'Guarded nest', 'Eggs and young survive better.', { brood: 0.08 }, 'den'),
  N('Brood', 3, 'growth', 'Fast growth', 'Young grow faster.', { brood: 0.05, fastgrow: 1 }, 'clutch'),
  N('Brood', 4, 'vigour', 'Hybrid vigour', 'Cross-breeding works across wider gaps.', { crossbreed: 0.1 }, 'cross'),
  N('Brood', 5, 'dynasty', 'Dynasty', 'Fertility ++', { fertility: 0.12, brood: 0.06 }, 'eight'),
];
/** a genome with the lineage's nodes applied (traits nudged, parts grown) */
export function applySkills(g: Genome, nodes: string[]): Genome {
  const out: Genome = { ...g };
  for (const id of nodes) {
    const n = SKILLS.find((s) => s.id === id); if (!n) continue;
    for (const [k, v] of Object.entries(n.fx)) {
      const cur = Number(out[k] ?? (k.startsWith('part_') ? 0 : 0.5));
      out[k] = k.startsWith('part_') || ['armour', 'speed', 'size', 'bite', 'senses', 'social', 'diet', 'immune', 'metab', 'heat', 'cold', 'fertility', 'brood'].includes(k) ? clamp01(cur + v) : v;
    }
  }
  return out;
}
export function canBuy(n: SkillNode, m: Meta, sp: string): string | null {
  const have = m.nodes[sp] ?? [];
  if (have.includes(n.id)) return 'owned';
  const prev = SKILLS.find((s) => s.branch === n.branch && s.tier === n.tier - 1);
  if (prev && !have.includes(prev.id)) return `needs ${prev.name}`;
  if (n.quest && !(m.quests[sp] ?? []).includes(n.quest)) return `quest: ${QUESTS.find((q) => q.id === n.quest)?.name}`;
  if (m.ep < n.cost) return `${n.cost} EP`;
  return null;
}

// ------------------------------------------------------------------------------------------------ meta save
export interface Lineage { sp: string; gen: number; genome: Genome; year: number; worldSeed: number; predators: number }
export interface Meta {
  ep: number; nodes: Record<string, string[]>; quests: Record<string, string[]>;
  lineage: Lineage | null; runs: number;
  history: { sp: string; gen: number; verdict: Verdict; p: number; cause: string; minutes: number }[];
}
const KEY = 'extant.meta1';
export const freshMeta = (): Meta => ({ ep: 0, nodes: {}, quests: {}, lineage: null, runs: 0, history: [] });
export function loadMeta(): Meta {
  try { const raw = localStorage.getItem(KEY); if (raw) return { ...freshMeta(), ...JSON.parse(raw) }; } catch { /* storage off */ }
  return freshMeta();
}
export function saveMeta(m: Meta) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* storage off */ } }
