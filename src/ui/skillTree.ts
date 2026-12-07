// THE PATH BOARD entry (K, the PATH dock slot). V9: one ordered PATH (src/research/path.ts) replaces mastery, the
// research queue, the Upgrader and the mission; this opens its board (src/research/ui/tree.ts). The old entry points
// (openSkillTree, the tab ids) keep working for every caller.
import type { Engine } from '../app/engine';
import type { Path } from '../research/path';
import type { Upgrades } from '../research/upgrades';
import { SkillTree, openTree } from '../research/ui/tree';
import { uiSfx } from './kit/sound';

export type TabId = 'path' | 'mastery' | 'research' | 'upgrader' | 'mission';
/** what the board reads: the game (or a stand-in with the same fields) */
export interface SkillHost { path?: Path; unlocks?: Path; upgrades?: Upgrades; emit?(ev: string, d?: any): void; [k: string]: any }

/** open the board over a game (idempotent; a second call closes it) */
export function openSkillTree(engine: Engine, host: SkillHost, _tab?: TabId, _sub?: string) {
  if (SkillTree.current) { SkillTree.current.close(); return null; }
  // the PATH slot is open from the landing (the dock shows it); a stand-in without a PATH opens too
  if (host.unlocks && !host.unlocks.has('dock:path')) { uiSfx('error', 0.7); return null; }
  return openTree(host, engine);
}

// ------------------------------------------------------------------ ?test=skills (alias of ?test=mastery)
export function testSkills(engine: Engine, P: URLSearchParams) { void import('../research/test').then((m) => m.testProgression(engine, P)); }
