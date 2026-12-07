// SCREENS v8 · the skill tree's words and pictures: what a grant opens (words + a thumbnail rendered from a 3D model),
// each requirement as a checklist row (label, current / needed with units, where it comes from), node progress, the
// Colony Index and Research Point rates, small icon copies at screen resolution, and the screen's material tiles.
// V9: the PATH's requirement kinds (src/research/path.ts): a lesson step, a CI tier, Research Points, a node first.
import { NODE, LANES, STEP_TEXT, CI_TIERS, ROWS, type PathNode as UnlockNode, type NodeState, type Req } from '../path';
import { iconCanvas } from './icons';
import { ITEMS, itemIcon } from '../../factory/items';
import { stepIcon } from '../../story/icons';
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
export const STATE_WORD: Record<NodeState, string> = { owned: 'OPEN', open: 'READY TO BUY', poor: 'NEEDS RP', locked: 'LOCKED' };
export const STATE_COL: Record<NodeState, string> = { owned: '#6ee07e', open: '#ffbe48', poor: '#e8a050', locked: '#e8705a' };
export const nice = (x: string) => x.replace(/_/g, ' ').toUpperCase();
export const itemName = (id: string) => (ITEMS as Record<string, { name?: string }>)[id]?.name ?? nice(id);
export const tierOf = (n: UnlockNode) => n.col + 1;

/** a feature id in words ('dock:build' -> 'The BUILD mode on the dock') */
export function grantWords(f: string): string {
  const [k, a] = f.split(':');
  if (k === 'dock') return `${nice(a)} on the dock`;
  if (k === 'hand') return a === 'forge' || a === 'bench' ? `${nice(a)} work in the pod fabricator` : `Hand recipe: ${itemName(a)}`;
  if (k === 'room') return !a ? 'The ROOM tool' : a === 'merge' ? 'L and T rooms' : `Room: ${nice(a)}`;
  if (k === 'opening') return `${nice(a)} openings in room walls`;
  if (k === 'item') return `${itemName(a)} can be made`;
  if (k === 'cy') return `Cyber part: ${nice(a.replace(/^cy_/, ''))}`;
  if (k === 'job') return `${nice(a)} job for a beast`;
  if (k === 'splice') return a.startsWith('+') ? `Splice odds ${a}%` : `${a} splice slots`;
  if (k === 'sys') return a === 'rp' ? 'Research Points' : nice(a);
  if (k === 'verb') return `Unit 07 can ${a}`;
  if (k === 'battery') return `Drone cells, grade ${a}`;
  if (k === 'capture') return `Capture ${a} beasts`;
  if (k === 'lab') return `Lab: ${nice(a)}`;
  return `${nice(f)} (build menu)`;
}
const DOCK_ICON: Record<string, string> = { build: 'factory', beasts: 'paw', lab: 'dna', path: 'nodes', troops: 'arms' };
const KIND_ICON: Record<string, string> = { hand: 'hammer', room: 'factory', opening: 'shield', item: 'gear', cy: 'claw', job: 'arms', splice: 'dna', sys: 'gauge', verb: 'pick', battery: 'battery', capture: 'socket', lab: 'flask' };
/** a thumbnail for what a grant opens (the atlas icon of its kind) */
export function grantIcon(f: string, owner: UnlockNode, css: number): HTMLCanvasElement {
  const [k, a] = f.split(':');
  const name = k === 'dock' ? DOCK_ICON[a] : KIND_ICON[k];
  return nodeIcon(name ?? owner.icon, css);
}

// ------------------------------------------------------------------ requirements as checklist rows
export interface ReqRow { ok: boolean; icon: () => HTMLCanvasElement | HTMLImageElement; label: string; value: string; frac: number | null; note?: string; kind: Req['k']; ref?: string }
export function reqRow(r: Req, _g: any, css = 24): ReqRow {
  if (r.k === 'need') { const n = NODE[r.id]; return { ok: r.ok, kind: 'need', ref: r.id, icon: () => nodeIcon(n?.icon ?? 'gear', css, r.ok ? 'phos' : 'dim'), label: `Open ${n?.name ?? r.id}`, value: r.ok ? 'open' : 'not yet', frac: null, note: r.ok ? undefined : 'Open it on the PATH first.' }; }
  if (r.k === 'step') {
    const row = ROWS.find((x) => 'step' in x.gate && x.gate.step === r.id);
    return { ok: r.ok, kind: 'step', ref: r.id, icon: () => icn(stepIcon('lens'), css), label: `Lesson: ${STEP_TEXT[r.id]}`, value: r.ok ? 'done' : r.of > 1 ? `${r.n} / ${r.of}` : 'not yet', frac: r.ok ? 1 : r.n / Math.max(1, r.of), note: r.ok ? undefined : `Teo's lesson${row ? ` (about ${row.t} in)` : ''}.` };
  }
  if (r.k === 'ci') return { ok: r.ok, kind: 'ci', icon: () => nodeIcon('nodes', css), label: `Colony Index tier ${r.need}`, value: `tier ${r.have} / ${r.need}`, frac: Math.min(1, r.have / Math.max(1, r.need)), note: r.ok ? undefined : `CI ${CI_TIERS[r.need - 1]} points: rooms, working beasts, lineages, machine output.` };
  return { ok: r.ok, kind: 'rp', icon: () => nodeIcon('flask', css), label: 'Research Points', value: `${r.have} / ${r.need} RP`, frac: Math.min(1, r.have / Math.max(1, r.need)), note: r.ok ? undefined : 'The Research Desk reads tissue samples and survey notes.' };
}
/** how far along a node is (0..1): each requirement counts, numbers by their share */
export function progressOf(rs: Req[], st: NodeState): number {
  if (st === 'owned') return 1; if (!rs.length) return 1;
  let s = 0; for (const r of rs) s += r.ok ? 1 : r.k === 'rp' || r.k === 'ci' ? Math.min(0.95, r.have / Math.max(1, r.need)) : r.k === 'step' ? Math.min(0.95, r.n / Math.max(1, r.of)) : 0;
  return s / rs.length;
}
/** Colony Index and Research Points gained per minute over the last five minutes of game time */
export function knowRate(g: any): Record<'ci' | 'rp', number> {
  const P = g?.path, now = g?.world?.time ?? 0, out = { ci: 0, rp: 0 };
  for (const e of (P?.ciLog ?? []) as { n: number; t: number }[]) if (now - e.t <= 300) out.ci += e.n;
  for (const e of (P?.rpLog ?? []) as { n: number; t: number }[]) if (now - e.t <= 300 && e.n > 0) out.rp += e.n;
  out.ci /= 5; out.rp /= 5;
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
