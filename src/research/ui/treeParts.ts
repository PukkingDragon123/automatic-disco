// SCREENS v8 · the skill tree's words and pictures: what a grant opens (words + a thumbnail rendered from a 3D model),
// each requirement as a checklist row (label, current / needed with units, where it comes from), node progress, the
// knowledge rate, small icon copies at screen resolution, and the screen's material tiles from the material library.
import { NODE, LANES, type UnlockNode } from '../unlocks';
import type { NodeState, Req } from '../progress';
import { iconCanvas } from './icons';
import { ITEMS, itemIcon } from '../../factory/items';
import { QUEST } from '../../story/questData';
import { stepIcon, DATA_ICON } from '../../story/icons';
import { portrait } from '../../social/portrait';
import { PEOPLE } from '../../social/social';
import { DATA_KINDS, DATA_NAME, DATA_FROM, type DataKind } from '../tech';
import { toolIcon } from '../../tools/models/icon';
import { hudIconBitmap } from '../../ui/hud7/icons3d';
import { libSample } from '../../ui/kit/libmat';

/** device px per CSS px for this screen's bitmaps (its UI zoom x the device ratio) */
let RES = 1;
export function setRes(r: number) { RES = Math.max(1, Math.min(4, r)); }
export function res() { return RES; }

/** a copy of a (shared, cached) icon canvas drawn at `css` CSS px and the screen's real resolution */
export function icn(src: HTMLCanvasElement | HTMLImageElement | null, css: number, cls = ''): HTMLCanvasElement {
  const cv = document.createElement('canvas'), px = Math.round(css * RES);
  cv.width = cv.height = px; cv.style.width = cv.style.height = css + 'px'; if (cls) cv.className = cls;
  const draw = () => {
    if (!src) return;
    const sw = (src as HTMLCanvasElement).width || (src as HTMLImageElement).naturalWidth, sh = (src as HTMLCanvasElement).height || (src as HTMLImageElement).naturalHeight;
    if (!sw || !sh) return;
    const c = cv.getContext('2d')!; c.clearRect(0, 0, px, px);
    const k = px / Math.max(sw, sh), up = k >= 1 && Math.abs(k - Math.round(k)) < 0.01;
    c.imageSmoothingEnabled = !up; c.imageSmoothingQuality = 'high';
    const w = sw * k, h = sh * k; c.drawImage(src, Math.round((px - w) / 2), Math.round((px - h) / 2), Math.round(w), Math.round(h));
  };
  if (src instanceof HTMLImageElement && !src.complete) src.addEventListener('load', draw, { once: true }); else draw();
  return cv;
}
const itemImgs = new Map<string, HTMLImageElement>();
export function itemImg(id: string, css = 32): HTMLImageElement {
  const px = css * RES > 40 ? 64 : 32, k = id + '|' + px;
  let im = itemImgs.get(k); if (!im) { im = new Image(); im.src = itemIcon(id, px); itemImgs.set(k, im); }
  return im;
}
/** an item icon as its own <img> at css px */
export function itemEl(id: string, css: number, cls = ''): HTMLImageElement {
  const im = new Image(); im.src = itemImg(id, css).src; im.width = im.height = css; im.className = cls; im.draggable = false; im.style.imageRendering = 'pixelated';
  return im;
}
/** the research atlas icon (rendered from its 3D model by the icon agent), at screen resolution */
export function nodeIcon(name: string, css: number, pal: 'phos' | 'dim' = 'phos', cls = '') { return icn(iconCanvas(name, pal), css, cls); }
/** a HUD icon (rendered from its 3D model) at screen resolution */
export function hudIco(name: string, css: number, state = '', cls = '') {
  const b = hudIconBitmap(name, Math.round(css * RES), state);
  return b ? icn(b, css, cls) : nodeIcon(name, css, 'phos', cls);
}

// ------------------------------------------------------------------ words
export const LANE: Record<string, (typeof LANES)[number]> = Object.fromEntries(LANES.map((l) => [l.id, l]));
export const STATE_WORD: Record<NodeState, string> = { owned: 'LEARNED', open: 'READY TO LEARN', poor: 'MISSING ITEMS', locked: 'LOCKED' };
export const STATE_COL: Record<NodeState, string> = { owned: '#6ee07e', open: '#ffbe48', poor: '#e8a050', locked: '#e8705a' };
export const nice = (x: string) => x.replace(/_/g, ' ').toUpperCase();
export const itemName = (id: string) => (ITEMS as Record<string, { name?: string }>)[id]?.name ?? nice(id);
export const tierOf = (n: UnlockNode) => n.col + 1;

/** a feature id in words ('dock:build' -> 'The BUILD mode on the dock') */
export function grantWords(f: string): string {
  const [k, a, b] = f.split(':');
  if (k === 'dock') return `${nice(a)} mode on the dock`;
  if (k === 'cat') return `${nice(a)} buildings in build mode`;
  if (k === 'tool') return a === 'custom' ? 'Custom tools at the ship workshop bench' : `${nice(a)} tool in the arsenal`;
  if (k === 'ship') return a === 'fn' ? `Ship function: ${nice(b ?? '')}` : `The ship's ${nice(a)} deck`;
  if (k === 'tech') return `${nice(a)} technology`;
  if (k === 'pod') return a === 'interior' ? 'The pod cabin: click the pod to build inside' : `Pod: ${nice(a)}`;
  if (k === 'empire') return `Empire: ${nice(a)}`;
  const n = Object.values(NODE).find((q) => q.grants.includes(f) && q.model === f);
  return `${nice(f)}${n ? '' : ' (structure)'}`;
}
const CAT_ICON: Record<string, string> = { storage: 'crate', extraction: 'pick', power: 'battery', processing: 'furnace', logistics: 'belt', habitat: 'shield', defence: 'gauge', decor: 'pole', research: 'flask', bio: 'sapling' };
const DOCK_ICON: Record<string, string> = { build: 'factory', research: 'lens', troops: 'arms', lab: 'dna', ship: 'telescope' };
const ROOM_ICON: Record<string, string> = { bridge: 'telescope', cargo: 'crate', lab: 'flask', medbay: 'cross', hangar: 'hive', engineering: 'core', mess: 'heart', quarters: 'heart', hydro: 'sapling', gym: 'heart' };
/** a thumbnail for what a grant opens (tools: the tool's own 3D model; the rest: the atlas icon of its kind) */
export function grantIcon(f: string, owner: UnlockNode, css: number): HTMLCanvasElement {
  const [k, a, b] = f.split(':');
  if (k === 'tool' && a !== 'custom') { const t = toolIcon(a, Math.round(css * RES)); if (t) return icn(t, css); }
  const name = k === 'dock' ? DOCK_ICON[a] : k === 'cat' ? CAT_ICON[a] : k === 'ship' ? (a === 'fn' ? 'gauge' : ROOM_ICON[a]) : k === 'tech' ? 'gear' : k === 'pod' ? 'armsocket' : k === 'empire' ? 'globe' : k === 'tool' ? 'gear' : owner.icon;
  void b;
  return nodeIcon(name ?? owner.icon, css);
}

// ------------------------------------------------------------------ requirements as checklist rows
export interface ReqRow { ok: boolean; icon: () => HTMLCanvasElement | HTMLImageElement; label: string; value: string; frac: number | null; note?: string; kind: Req['k']; ref?: string }
export function reqRow(r: Req, g: any, css = 24): ReqRow {
  if (r.k === 'need') { const n = NODE[r.id]; return { ok: r.ok, kind: 'need', ref: r.id, icon: () => nodeIcon(n?.icon ?? 'gear', css, r.ok ? 'phos' : 'dim'), label: `Learn ${n?.name ?? r.id}`, value: r.ok ? 'learned' : 'not yet', frac: null, note: r.ok ? undefined : `${LANE[n?.lane ?? 'core']?.name ?? ''} lane, tier ${n ? tierOf(n) : '?'}` }; }
  if (r.k === 'quest') {
    const q = QUEST[r.id], step = q?.steps[Math.min(q.steps.length - 1, r.n)];
    return { ok: r.ok, kind: 'quest', ref: r.id, icon: () => icn(stepIcon(q?.icon ?? 'lens', q?.giver), css), label: `Quest: ${q?.title ?? r.id}`, value: r.ok ? 'done' : `step ${Math.min(r.of, r.n + 1)} / ${r.of}`, frac: r.ok ? 1 : r.n / Math.max(1, r.of), note: r.ok ? undefined : step ? `Next: ${step.text}` : undefined };
  }
  if (r.k === 'close') {
    const p = PEOPLE[r.npc];
    return { ok: r.ok, kind: 'close', ref: r.npc, icon: () => icn(portrait(r.npc), css), label: `Closeness with ${p?.name ?? r.npc}`, value: `level ${r.have} / ${r.need}`, frac: Math.min(1, r.have / Math.max(1, r.need)), note: r.ok ? undefined : 'Talk to them, help them, give them gifts' };
  }
  if (r.k === 'know') return { ok: r.ok, kind: 'know', ref: r.kind, icon: () => icn(stepIcon(DATA_ICON[r.kind]), css), label: `${cap(DATA_NAME[r.kind])} knowledge`, value: `${r.have} / ${r.need} pts`, frac: Math.min(1, r.have / Math.max(1, r.need)), note: r.ok ? undefined : `Scan ${DATA_FROM[r.kind]}` };
  return { ok: r.ok, kind: 'item', ref: r.id, icon: () => itemEl(r.id, css), label: itemName(r.id), value: `${r.have} / ${r.need} in stores`, frac: Math.min(1, r.have / Math.max(1, r.need)), note: r.ok ? undefined : `${r.need - r.have} more needed` };
}
const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
/** how far along a node is (0..1): each requirement counts, numbers by their share */
export function progressOf(rs: Req[], st: NodeState): number {
  if (st === 'owned') return 1; if (!rs.length) return 1;
  let s = 0; for (const r of rs) s += r.ok ? 1 : r.k === 'know' || r.k === 'item' || r.k === 'close' ? Math.min(0.95, r.have / Math.max(1, r.need)) : r.k === 'quest' ? Math.min(0.95, r.n / Math.max(1, r.of)) : 0;
  return s / rs.length;
}
/** knowledge gathered per minute over the last five minutes of game time (from the research log) */
export function knowRate(g: any): Record<DataKind, number> {
  const R = g?.research, out = { bio: 0, geo: 0, energy: 0, xeno: 0 } as Record<DataKind, number>;
  const now = g?.world?.time ?? 0, log = (R?.log ?? []) as { data: Partial<Record<DataKind, number>>; t: number }[];
  for (const e of log) { if (now - e.t > 300) continue; for (const k of DATA_KINDS) out[k] += e.data[k] ?? 0; }
  for (const k of DATA_KINDS) out[k] = out[k] / 5;
  return out;
}

// ------------------------------------------------------------------ material tiles (the material library, painted the Limbophobia way)
const tiles = new Map<string, string>();
/** a library material as a CSS background tile (darkened / tinted), shown at 2 CSS px per texel */
export function matTile(name: string, k: number, tint: [number, number, number] = [1, 1, 1]): { url: string; w: number; h: number } {
  const key = `${name}|${k}|${tint}`, p = libSample(name, 2);
  let url = tiles.get(key);
  if (!url) {
    const cv = document.createElement('canvas'); cv.width = p.w; cv.height = p.h;
    const c = cv.getContext('2d')!, img = c.createImageData(p.w, p.h), d = img.data;
    for (let i = 0; i < p.w * p.h * 4; i += 4) { d[i] = p.data[i] * k * tint[0]; d[i + 1] = p.data[i + 1] * k * tint[1]; d[i + 2] = p.data[i + 2] * k * tint[2]; d[i + 3] = 255; }
    c.putImageData(img, 0, 0); url = cv.toDataURL(); tiles.set(key, url);
  }
  return { url, w: p.w, h: p.h };
}

// ------------------------------------------------------------------ tiny pixel glyphs: a tick and a cross with ink
const glyphs = new Map<string, string>();
export function glyph(kind: 'tick' | 'cross' | 'dot'): string {
  let u = glyphs.get(kind); if (u) return u;
  const T = kind === 'tick'
    ? ['..........##', '.........#OO#', '........#OO#.', '..##...#OO#..', '.#OO#.#OO#...', '..#OO#OO#....', '...#OOO#.....', '....#O#......', '.....#.......']
    : kind === 'cross'
      ? ['.##.....##.', '#OO#...#OO#', '.#OO#.#OO#.', '..#OO#OO#..', '...#OOO#...', '..#OO#OO#..', '.#OO#.#OO#.', '#OO#...#OO#', '.##.....##.']
      : ['.###.', '#OOO#', '#OOO#', '#OOO#', '.###.'];
  const W = Math.max(...T.map((r) => r.length)), H = T.length, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!, col = kind === 'tick' ? '#5ce070' : kind === 'cross' ? '#f05a3a' : '#e8e0c0';
  T.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') { c.fillStyle = '#08090c'; c.fillRect(x, y, 1, 1); } else if (ch === 'O') { c.fillStyle = col; c.fillRect(x, y, 1, 1); } }));
  u = cv.toDataURL(); glyphs.set(kind, u); return u;
}
