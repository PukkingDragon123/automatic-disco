// BEASTS: the lineage book and save/load. A lineage is a new combination of shown regions and grafts; the book names
// it once (an archetype's name, a species', or a cross's) and counts its members (the Colony Index's +5 per new
// lineage reads `isNew`). Save writes the beasts (genomes, implants, needs, meter, age, jobs, litters carried), the
// book and the next id as plain JSON; load rebuilds them (derived caches are rebuilt on use).
import { SLOTS, type Genome } from './genome';
import { lineageKey, lineageName } from './pheno';
import type { Beast } from './beast';

export interface LineageEntry { key: string; name: string; first: number; count: number }
export class LineageBook {
  map = new Map<string, LineageEntry>();
  /** note a newborn or catch: its lineage, named on first sight */
  note(g: Genome, now: number): LineageEntry & { isNew: boolean } {
    const key = lineageKey(g);
    let e = this.map.get(key), isNew = false;
    if (!e) { e = { key, name: lineageName(g), first: now, count: 0 }; this.map.set(key, e); isNew = true; }
    e.count++;
    return { ...e, isNew };
  }
  get size() { return this.map.size; }
  list() { return [...this.map.values()]; }
}

export const SAVE_VERSION = 1;
export interface BeastsSave { v: number; nextId: number; beasts: Beast[]; lineages: LineageEntry[] }

const strip = (b: Beast): Beast => {
  const o = JSON.parse(JSON.stringify(b, (k, v) => (k.startsWith('_') ? undefined : v))) as Beast;
  return o;
};
export function saveBeasts(beasts: readonly Beast[], book: LineageBook, nextId: number): BeastsSave {
  return { v: SAVE_VERSION, nextId, beasts: beasts.map(strip), lineages: book.list().map((e) => ({ ...e })) };
}
/** load a save (null if it is not one this version reads) */
export function loadBeasts(s: unknown): { beasts: Beast[]; book: LineageBook; nextId: number } | null {
  const o = s as BeastsSave;
  if (!o || typeof o !== 'object' || o.v !== SAVE_VERSION || !Array.isArray(o.beasts)) return null;
  const beasts = o.beasts.map((b) => strip(b));
  for (const b of beasts) if (!b.genome?.slots || SLOTS.some((k) => !Array.isArray(b.genome.slots[k]) || b.genome.slots[k].length !== 2)) return null;
  const book = new LineageBook();
  for (const e of o.lineages ?? []) book.map.set(e.key, { ...e });
  return { beasts, book, nextId: Math.max(o.nextId | 0, ...beasts.map((b) => b.id + 1), 1) };
}
