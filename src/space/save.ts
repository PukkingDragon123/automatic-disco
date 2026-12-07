// MERIDIAN's save (V9 section 3): one slot in localStorage under 'meridian.save1', apart from ODDWORLD's saves.
// It holds the mission: the seed, when it began, and the run's flags (the asteroid base rides in flags['base'],
// src/space/rock/sim.ts Base.save; later rounds add their own flags beside it). The ship-hub QA route
// (shipFlow.ts) keeps its run in a slot of its own, SHIP_KEY.
export const SAVE_KEY = 'meridian.save1';
export const SHIP_KEY = 'meridian.ship1';
export const SAVE_V = 1;

export interface SpaceSave { v: number; seed: number; created: number; saved: number; flags: Record<string, unknown> }

export function readSave(key = SAVE_KEY): SpaceSave | null {
  try {
    const s = localStorage.getItem(key); if (!s) return null;
    const d = JSON.parse(s) as SpaceSave;
    return d && d.v === SAVE_V && Number.isFinite(d.seed) && d.flags && typeof d.flags === 'object' ? d : null;
  } catch { return null; }
}
export function writeSave(d: SpaceSave, key = SAVE_KEY): boolean { try { localStorage.setItem(key, JSON.stringify(d)); return true; } catch { return false; } }
export function clearSave(key = SAVE_KEY) { try { localStorage.removeItem(key); } catch { /* storage off */ } }
