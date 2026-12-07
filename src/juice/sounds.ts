// JUICE SOUNDS (V9.md 4 "Audio"): the recorded CC0 sounds the juice plays, registered on the game's sound bank
// (src/audio/audio.ts defineSfx; files in public/sfx/game and public/sfx/amb, credited in CREDITS.md). Recorded only:
// the code picks a variant and varies its pitch and level, nothing is synthesised.
//   thunk        a heavy thing set down on dirt (a log dropped on the ground; +-5% pitch, lower when heavier)
//   thunk-metal  the same on steel feet (a heavy metal object on dirt)
//   hammer       one hammer blow on a nail          saw          a hand saw stroke through a plank
//   door-creak   a wooden door on its hinges        clank        sheet metal knocked
//   cough        a man's cough (Teo)                alarm-bell   a fire alarm bell (a beast goes rogue)
//   weld         an arc welder's sparks with an electric zap layered on (the implant table)
//   call-<sp>    a species' call (stiltwool, mossback, dungbull, fourhand, knuckler, gapejaw, fanfin, woolpuff, titan)
//   speciesCall(c) / creatureCall(c, v)   the call for a creature: its own species' when there is one, else the
//                                         generic small / large call by size
import { defineSfx, sfx, type SfxDef } from '../audio/audio';
import { vars } from '../audio/samples';
import type { Creature } from '../game/creature';

const G = 'sfx/game/';
const CALLS: Record<string, [number, number, number]> = {
  // species: [variants, gain, base rate]
  stiltwool: [1, 0.5, 1], mossback: [3, 0.6, 0.85], dungbull: [2, 0.55, 0.9], fourhand: [4, 0.45, 1], knuckler: [1, 0.55, 0.9],
  gapejaw: [1, 0.5, 0.8], fanfin: [1, 0.4, 0.9], woolpuff: [2, 0.4, 1.1], titan: [3, 0.75, 0.7],
};
const DEFS: Record<string, SfxDef> = {
  thunk: { f: vars(G + 'thunk_', 3), g: 0.85, e: 0.22, j: 0.1, w: 0.12 },
  'thunk-metal': { f: [G + 'thunk_4'], g: 0.7, e: 0.2, j: 0.1, w: 0.12, l: vars(G + 'thunk_', 3), lg: 0.35, lr: 0.9 },
  hammer: { f: vars(G + 'hammer_', 4), g: 0.55, j: 0.08, w: 0.18 },
  saw: { f: vars(G + 'saw_', 2), g: 0.4, j: 0.08, w: 0.1 },
  'door-creak': { f: vars(G + 'door_creak_', 3), g: 0.45, j: 0.1, w: 0.15 },
  clank: { f: vars(G + 'clank_', 3), g: 0.5, j: 0.1, w: 0.2 },
  cough: { f: vars(G + 'cough_', 3), g: 0.6, j: 0.05, w: 0.1 },
  'alarm-bell': { f: [G + 'alarm_bell_1'], g: 0.42, j: 0.03, w: 0.25 },
  weld: { f: [G + 'weld_1'], g: 0.55, j: 0.08, w: 0.15, l: vars(G + 'zap_', 3), lg: 0.35, lr: 1.1 },
};
for (const [sp, [n, g, r]] of Object.entries(CALLS)) DEFS['call-' + sp] = { f: vars(G + `call_${sp}_`, n), g, r, e: 0.35, j: 0.1, w: 0.2 };
defineSfx(DEFS);

let archetypeOfC: ((c: Creature) => string | null) | null = null;
/** how a creature's archetype is found (the juice system asks the ranch: a Dungbull or Fourhand is a spliced body) */
export function setCallArchetype(f: ((c: Creature) => string | null) | null) { archetypeOfC = f; }
/** the bestiary species (or the archetype) a creature's call comes from, when it has a recorded one */
export function speciesCall(c: Creature): string | null {
  if (c.titan) return 'call-titan';
  const a = archetypeOfC?.(c);
  if (a && CALLS[a]) return 'call-' + a;
  const id = c.sp.design.beast ?? '';
  return CALLS[id] ? 'call-' + id : null;
}
/** a creature calls: its species' recorded call, else the generic small / large call by size */
export function creatureCall(c: Creature, v = 1) {
  const id = speciesCall(c);
  if (id) sfx(id, Math.max(0.5, Math.min(1.8, c.size / (c.titan ? 8 : 1.6))), v);
  else sfx('call', c.size, v);
}
