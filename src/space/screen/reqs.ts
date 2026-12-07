// What a locked ship function needs, in chips and words (moved out of the shared ui/kit3d/ui.ts in the V9 split:
// these read ODDWORLD's progression through compat.ts, and shrink away as MERIDIAN gets its own).
//   reqChips(game, feature)   bondChip(npc, have, need)   reqLines(game, feature)   reqSentence(game, feature)
//   iconOf(name, pal) / itemImg(id, px)                    icon canvases
import { plate } from '../../ui/kit/mat';
import { chip, div, artCanvas, clean, type ReqLine } from '../../ui/kit3d/ui';
export type { ReqLine };
import { portrait } from '../../limbo/human/portrait';
import { iconCanvas, stepIcon, DATA_ICON, PEOPLE, NODE, QUEST, itemIcon, ITEMS, type PalKey, type Req } from '../compat';

const icons = new Map<string, HTMLCanvasElement>();
export function iconOf(name: string, pal: PalKey = 'amber'): HTMLCanvasElement { const k = name + pal; let c = icons.get(k); if (!c) { c = iconCanvas(name, pal); icons.set(k, c); } return c; }
const imgs = new Map<string, HTMLImageElement>();
export function itemImg(id: string, px = 32): HTMLImageElement {
  const k = id + px; let im = imgs.get(k);
  if (!im) { im = new Image(); try { im.src = itemIcon(id as never, px); } catch { /* unknown item */ } imgs.set(k, im); }
  return im;
}

// ------------------------------------------------------------------ the physical key
/** the requirement chips of the node that grants a feature (knowledge, items, a quest, the bond with a face) */
export function reqChips(game: any, feature: string): HTMLDivElement[] {
  const U = game?.unlocks; if (!U) return [];
  const n = U.nodeFor?.(feature); if (!n) return [];
  const reqs: Req[] = U.reqs(n.id);
  const out: HTMLDivElement[] = [];
  for (const r of reqs) {
    if (r.ok && r.k !== 'close') continue;
    if (r.k === 'know') out.push(chip(stepIcon(DATA_ICON[r.kind]), `${r.have}/${r.need}`, { ok: r.ok }));
    else if (r.k === 'item') out.push(chip(itemImg(r.id, 32), `${r.have}/${r.need}`, { ok: r.ok }));
    else if (r.k === 'close') out.push(bondChip(r.npc, r.have, r.need));
    else if (r.k === 'quest') { const q = (QUEST as Record<string, { icon?: string; giver?: string } | undefined>)[r.id]; out.push(chip(stepIcon(q?.icon ?? 'lens', q?.giver), `${r.n}/${r.of}`, { ok: r.ok })); }
    else if (r.k === 'need') out.push(chip(iconOf(NODE[r.id]?.icon ?? 'gear', 'steel'), '', { ok: r.ok }));
  }
  return out;
}
/** a person's face and their bond pips (filled to what you have, the needed ones marked) */
export function bondChip(npc: string, have: number, need: number): HTMLDivElement {
  const el = div('s7-chip');
  const W = 22 + 5 * 6 + 6, H = 22;
  const cv = artCanvas(W, H, ''); const c = cv.getContext('2d')!;
  c.putImageData(plate(W, H, { mat: 'enamel', seed: 3, chamfer: 2, wear: 0.3, lip: 1, grime: 0.2 }).image(), 0, 0);
  const f = portrait(npc);
  if (f) c.drawImage(f, 2, 2, 18, 18);
  else { c.fillStyle = PEOPLE[npc]?.col ?? '#c8a060'; c.fillRect(4, 4, 14, 14); }
  for (let i = 0; i < 5; i++) {
    const x = 23 + i * 6, on = i < have, nd = i < need;
    c.fillStyle = '#08090c'; c.fillRect(x - 1, 7, 6, 8);
    c.fillStyle = on ? '#ffc040' : nd ? '#7a3a1a' : '#4a4a44'; c.fillRect(x, 8, 4, 6);
    if (on) { c.fillStyle = '#fff0b0'; c.fillRect(x, 8, 2, 1); }
  }
  el.append(cv);
  return el;
}
// ------------------------------------------------------------------ requirements in words
const KNOW_NAME: Record<string, string> = { bio: 'Bio', geo: 'Geo', energy: 'Energy', xeno: 'Xeno' };
/** the node that opens a feature and its requirements, each as a line of words ("4 Copper Wire (have 2)") */
export function reqLines(game: any, feature: string): { node: string | null; lines: ReqLine[] } {
  const U = game?.unlocks; if (!U) return { node: null, lines: [] };
  const n = U.nodeFor?.(feature); if (!n) return { node: null, lines: [] };
  const out: ReqLine[] = [];
  for (const r of U.reqs(n.id) as Req[]) {
    if (r.k === 'know') out.push({ icon: stepIcon(DATA_ICON[r.kind]), text: `${r.need} ${KNOW_NAME[r.kind] ?? r.kind} knowledge (have ${r.have})`, ok: r.ok });
    else if (r.k === 'item') out.push({ icon: itemImg(r.id, 32), text: `${r.need} ${clean(ITEMS[r.id]?.name ?? r.id)} (have ${r.have})`, ok: r.ok });
    else if (r.k === 'close') out.push({ icon: portrait(r.npc), text: `${clean(PEOPLE[r.npc]?.name ?? r.npc)}: bond ${r.need} (now ${r.have})`, ok: r.ok });
    else if (r.k === 'quest') { const q = (QUEST as Record<string, { icon?: string; giver?: string; title?: string } | undefined>)[r.id]; out.push({ icon: stepIcon(q?.icon ?? 'lens', q?.giver), text: `Quest: ${clean(q?.title ?? r.id)} (${r.n}/${r.of})`, ok: r.ok }); }
    else if (r.k === 'need') out.push({ icon: iconOf(NODE[r.id]?.icon ?? 'gear', 'steel'), text: `Learn ${clean(NODE[r.id]?.name ?? r.id)} first`, ok: r.ok });
  }
  return { node: clean(n.name), lines: out };
}
/** one sentence: "Needs 2 Geo knowledge, 4 Copper Wire, Teo Barrera bond 2" (only what is still missing) */
export function reqSentence(game: any, feature: string): string {
  const { lines } = reqLines(game, feature), miss = lines.filter((l) => !l.ok).map((l) => l.text.replace(/ \((have|now) .*\)$/, ''));
  return miss.length ? 'Needs ' + miss.join(', ') : 'Ready to learn on the research tree';
}
