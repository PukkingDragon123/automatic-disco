// The Breeding Pen's courtship gate (beasts/ranch.ts calls it before a pairing conceives): the fauna system registers
// the world's Courtship here; without one the pen conceives as before ('none').
import type { World } from '../../game/world';
import type { Creature } from '../../game/creature';
import type { Courtship } from './runtime';

const BY = new WeakMap<World, Courtship>();
export function registerCourtship(w: World, c: Courtship) { BY.set(w, c); }
export const courtshipOf = (w: World) => BY.get(w) ?? null;
/** 'wait' while the pair displays, then 'won' (conceive now) or 'lost' (not this time: try again later); 'none': no gate */
export function penCourtship(w: World, a: Creature | null | undefined, b: Creature | null | undefined): 'none' | 'wait' | 'won' | 'lost' {
  const C = BY.get(w);
  return C ? C.penGate(a, b) : 'none';
}
