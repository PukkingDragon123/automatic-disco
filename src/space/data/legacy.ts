// The old ship screens' store helpers (the supply capsule and the specimen bench under ?test=ship), copied from
// ODDWORLD's research/util so MERIDIAN no longer imports its progression code: the first item id that exists wins
// (pick), what the stores hold (have) and an all-or-nothing take (pay). Only the item catalogue still comes through
// src/space/compat.ts (for the item names and icons).
import { ITEMS } from '../compat';

/** the first item id that exists in the catalogue */
export function pick(...ids: string[]): string { for (const id of ids) if (ITEMS[id]) return id; return ids[ids.length - 1]; }
interface Stores { count?(id: string): number; take?(id: string, n: number): boolean; put?(id: string, n: number): void }
const stores = (g: unknown) => (g as { factory?: Stores } | null)?.factory ?? null;
export function have(g: unknown, id: string): number { try { return Math.floor(stores(g)?.count?.(id) ?? 0); } catch { return 0; } }
export function canPay(g: unknown, cost: Record<string, number>) { for (const k in cost) if (have(g, k) < cost[k]) return false; return true; }
/** take every item or none */
export function pay(g: unknown, cost: Record<string, number>): boolean {
  if (!canPay(g, cost)) return false;
  const f = stores(g); if (!f?.take) return false;
  const done: [string, number][] = [];
  for (const k in cost) { if (!cost[k]) continue; if (f.take(k, cost[k])) done.push([k, cost[k]]); else { for (const [id, n] of done) f.put?.(id, n); return false; } }
  return true;
}
