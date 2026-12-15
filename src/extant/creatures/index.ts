// EXTANT creature bodies (DESIGN.md 15): the game loads this module through import.meta.glob and calls createBody for
// every animal. Species the creatures team has modelled (roster.gen.ts, `npm run creatures:build`) get their skinned
// model, procedural motion, active ragdoll and tearable carcass; any other species keeps the placeholder body.
import type { BodyFactory } from '../body';
import { placeholderBody } from '../game/placeholder';
import { hasModel } from './assets';
import { makeBody } from './glbBody';

export const glbBody: BodyFactory = async (speciesId, genome) => {
  if (!hasModel(speciesId)) return placeholderBody(speciesId, genome);
  try { return await makeBody(speciesId, genome); }
  catch (e) { console.warn('[creatures] model failed, the placeholder stands in:', speciesId, e); return placeholderBody(speciesId, genome); }
};
export const createBody: BodyFactory = glbBody;
export { ROSTER } from './roster.gen';
