// V9: the v7 unlock graph's progress is the PATH now (src/research/path.ts). This file keeps the old names for the
// callers that still import them: `Unlocks` is the Path; `Req` and `NodeState` are the v7 shapes that MERIDIAN's own
// copy (src/space/compat.ts) still reads. ODDWORLD code reads path.ts's own Req.
export { Path as Unlocks } from './path';
export type NodeState = 'owned' | 'open' | 'poor' | 'locked';
/** the v7 requirement shapes (MERIDIAN's screens) */
export type Req =
  | { k: 'need'; id: string; ok: boolean }
  | { k: 'know'; kind: string; have: number; need: number; ok: boolean }
  | { k: 'item'; id: string; have: number; need: number; ok: boolean }
  | { k: 'close'; npc: string; have: number; need: number; ok: boolean }
  | { k: 'quest'; id: string; n: number; of: number; ok: boolean };
export interface QuestLike { done(id: string): boolean; progress(id: string): [number, number] }
export interface SocialLike { level(id: string): number }
