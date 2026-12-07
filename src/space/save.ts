// MERIDIAN's save (V9 section 3): one slot in localStorage under 'meridian.save1', apart from ODDWORLD's saves.
// It holds the mission: the galaxy seed, when it began, and the run's flags (the managed ship rides in
// flags['ship.v8'], src/space/sim/state.ts runStore; the surface drops in flags['drops']).
export const SAVE_KEY = 'meridian.save1';
export const SAVE_V = 1;

export interface SpaceSave { v: number; seed: number; created: number; saved: number; flags: Record<string, unknown> }

export function readSave(): SpaceSave | null {
  try {
    const s = localStorage.getItem(SAVE_KEY); if (!s) return null;
    const d = JSON.parse(s) as SpaceSave;
    return d && d.v === SAVE_V && Number.isFinite(d.seed) && d.flags && typeof d.flags === 'object' ? d : null;
  } catch { return null; }
}
export function writeSave(d: SpaceSave): boolean { try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); return true; } catch { return false; } }
export function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* storage off */ } }
