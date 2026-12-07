// ?test=archetypes: the ten archetypes in the real game (the gallery, &eval=rogue the episodes, &eval=reach the splice
// paths). The harness lives with the beasts: beasts/qa.arch.ts.
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const { runArchetypes } = await import('../beasts/qa.arch');
  return runArchetypes(engine, input, P);
}
