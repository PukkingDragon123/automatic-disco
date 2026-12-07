// THE MISSION (V9: stubbed to nothing). There is no ship in orbit any more: no quotas, no deadlines, no strikes, no
// recall and no supply drops (V9 pillar 2: nothing from nothing; the wreck's salvage is the only starting stock).
// The class keeps its old shape so the screens and saves that still read it (research/index.ts, the skill tree's
// tabs, the empire's standing, story/director.ts) keep working; every call is a no-op. R2's PATH (research/path.ts)
// replaces it.
import type { Game } from '../game/game';
import type { DataKind } from './tech';

/** the sender on the transmission strip (research/ui/transmit.ts): the programme, not a ship */
export const SHIP = 'UNAA PROGRAMME';
export type QKind = 'data' | 'items' | 'milestone';
export interface Milestone { k: 'workers' | 'power' | 'building' | 'techs' | 'upgrades' | 'scans'; n: number; kind?: string; label: string }
export interface Quota {
  id: string; no: number; kind: QKind; title: string; brief: string;
  data?: Partial<Record<DataKind, number>>; items?: Record<string, number>; milestone?: Milestone;
  issued: number; due: number; state: 'open' | 'met' | 'missed';
  reward: { items: Record<string, number>; rep: number };
  at?: number; early?: boolean;
}
type Ev = 'quota' | 'drop' | 'recall';

export class Mission {
  readonly quotas: Quota[] = [];
  strikes = 0; rep = 50; no = 0;
  next = Infinity;
  recalled = false;
  readonly drops: { x: number; z: number; t: number; items: Record<string, number> }[] = [];
  difficulty = 1;
  constructor(readonly g: Game | null) {}
  /** nothing is ever emitted; the unsubscribe is returned for the callers that keep it */
  on(_ev: Ev, _fn: (d: unknown) => void) { return () => {}; }
  open(): Quota[] { return []; }
  get(_id: string): Quota | null { return null; }
  progress(_q: Quota) { return { k: 0, text: '', ok: false }; }
  measure(_m: Milestone) { return 0; }
  issue(): Quota | null { return null; }
  transmit(_id: string) { return false; }
  recall() { /* no ship, no recall */ }
  drop(_items: Record<string, number>) { /* no ship, no drops */ }
  landed(_d: { x: number; z: number; items: Record<string, number> }) { /* nothing ever lands */ }
  tick(_dt: number) { /* no quotas */ }
  toJSON() { return { rep: this.rep }; }
  load(d: unknown) { const r = Number((d as { rep?: number } | null)?.rep); if (Number.isFinite(r)) this.rep = r; }
}
