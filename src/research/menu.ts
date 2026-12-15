// THE BUILD MENU'S REACH (V9 1, "Not overwhelming, in practice"): at most 6 entries to 0:30, 12 to 1:00, 20 at 2:00;
// locked entries are hidden except the NEXT one, shown as a silhouette (the teaser). One menu entry may hold several
// kinds (research/path.ts MENU_ENTRY: the fittings, the lab benches, the ROOM tool and its openings ...).
//   menuEntries(g)        { open, teaser, teaserKind, kinds, cap }: the entries open now (ids), the one teaser entry
//                         and the kind it shows, the visible kinds per entry (open kinds only), the cap for the clock
//   visibleKind(g, kind)  is this kind on the menu now (open, or the teaser's card)
//   entryCountWith(g, fs) how many entries would be open with these extra PATH features (the PATH's cap check)
// The build catalogue (ui/build/catalog.ts) and the QA read this; research/index.ts gives the PATH its cap check.
import type { Game } from '../game/game';
import { FDEFS, FKINDS, type FKind } from '../factory/defs';
import { buildingLock } from '../logistics/unlocks';
import { entryOf, featureOfKind, menuCap, NODE, type Path } from './path';

const pathOf = (g: Game) => (g as unknown as { path?: Path }).path ?? null;
/** the kinds the build menu can ever show (the catalogue's tabs leave out the hidden internal pieces) */
const menuKinds = () => FKINDS.filter((k) => !FDEFS[k]?.hidden);

export interface MenuView {
  /** the entries open now, in catalogue order */
  open: string[];
  /** the next locked entry on the PATH (its silhouette shows), or null */
  teaser: string | null;
  /** the kind the teaser card shows */
  teaserKind: FKind | null;
  /** the open kinds of each open entry */
  kinds: Record<string, FKind[]>;
  /** the cap for the play clock now */
  cap: number;
}

/** where on the PATH a locked kind opens: its node's column (table row; an RP node sits half a column after its tier) */
function pathOrder(p: Path, kind: FKind): number {
  const n = p.nodeFor(featureOfKind(kind)) ?? p.nodeFor(kind);
  if (!n) return Infinity;
  return n.col + (n.sub ?? 0) * 0.01;
}

export function menuEntries(g: Game): MenuView {
  const p = pathOf(g);
  const min = p ? p.played() / 60 : 0;
  // (no prototype: an entry may be called 'constructor')
  const open: string[] = [], kinds: Record<string, FKind[]> = Object.create(null);
  let teaser: string | null = null, teaserKind: FKind | null = null, best = Infinity;
  const locked: FKind[] = [];
  for (const k of menuKinds()) {
    const l = buildingLock(g, k);
    if (l.ok) { const e = entryOf(k); if (!kinds[e]) { kinds[e] = []; open.push(e); } kinds[e].push(k); }
    else if (!l.hidden) locked.push(k);
  }
  if (p) for (const k of locked) {
    const e = entryOf(k); if (kinds[e]) continue; // a locked variant of an open entry is not a new entry
    const o = pathOrder(p, k);
    if (o < best) { best = o; teaser = e; teaserKind = k; }
  }
  return { open, teaser, teaserKind, kinds, cap: menuCap(min) };
}

/** is this kind on the build menu now: open, or the teaser entry's card */
export function visibleKind(g: Game, kind: FKind, view = menuEntries(g)): boolean {
  if (buildingLock(g, kind).ok) return true;
  return view.teaserKind === kind;
}

/** how many entries would be open if the PATH also granted these features (a row about to open) */
export function entryCountWith(g: Game, extra: Set<string>): number {
  const p = pathOf(g); if (!p) return 0;
  const s = new Set<string>();
  for (const k of menuKinds()) {
    if (!p.covers(k)) continue;
    if (p.has(k) || extra.has(k) || extra.has(featureOfKind(k))) s.add(entryOf(k));
  }
  return s.size;
}
/** the features a table row's nodes grant */
export const rowGrants = (ids: string[]) => new Set(ids.flatMap((id) => NODE[id]?.grants ?? []));
