// The hand recipes (V9 2.1, the brief's src/robot/handcraft.ts). Under the lead decision Unit 07 is the crashed pod's
// AI, not a walking body, so the hand work runs in the POD FABRICATOR (src/colony/fabricator.ts: the queue, the
// power draw, the panel on key C). This module is the stable import for teammates: the recipe table, the 3x machine
// time factor, and the bench names. The progression agent locks recipes with `colony.fab.setGate(fn)`.
export { HAND_RECIPES, HAND_RECIPE, HAND_X, BENCH_NAME, type HandRecipe, type Bench } from '../colony/fabricator';
