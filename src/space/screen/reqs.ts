// What a locked ship function needs, in chips and words (the old ship screens under ?test=ship). MERIDIAN's own
// progression is src/space/data/goals.ts (the asteroid base): the ship's research-tree requirements no longer exist in
// this game (its runs carry no ODDWORLD unlock tree), so these answer "nothing needed" without reading ODDWORLD's
// progression modules; only the item icons still come through compat.ts.
//   reqChips(game, feature)   reqLines(game, feature)   reqSentence(game, feature)   itemImg(id, px)
import type { ReqLine } from '../../ui/kit3d/ui';
export type { ReqLine };
import { itemIcon } from '../compat';

const imgs = new Map<string, HTMLImageElement>();
export function itemImg(id: string, px = 32): HTMLImageElement {
  const k = id + px; let im = imgs.get(k);
  if (!im) { im = new Image(); try { im.src = itemIcon(id as never, px); } catch { /* unknown item */ } imgs.set(k, im); }
  return im;
}
/** the requirement chips of a locked feature: none in MERIDIAN (no research tree on the ship) */
export function reqChips(_game: unknown, _feature: string): HTMLDivElement[] { return []; }
/** the node that opens a feature and its requirements in words: none in MERIDIAN */
export function reqLines(_game: unknown, _feature: string): { node: string | null; lines: ReqLine[] } { return { node: null, lines: [] }; }
/** one sentence of what is still missing */
export function reqSentence(game: unknown, feature: string): string {
  const { lines } = reqLines(game, feature), miss = lines.filter((l) => !l.ok).map((l) => l.text);
  return miss.length ? 'Needs ' + miss.join(', ') : 'Ready to learn on the research tree';
}
