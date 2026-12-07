// Expedition save slots for the title's LOAD and CONTINUE (MENU v8). The game keeps one live save ('oddworld.save',
// flow.ts); every time it is written, flow.persist calls recordSlot, which files a copy per expedition (the run's seed
// and the day it started) with what the save card shows: the world and the settlement being played, the empire's
// play clock, settlements, population and buildings, difficulty, when it was saved, and a thumbnail of the frame
// (the game's own view, without the UI) when one is on screen. LOAD puts a slot back as the live save.
//   listSlots()  latestSlot()  recordSlot(save, flow)  loadSlot(id)  deleteSlot(id)  thumbOf(id)  ensureLegacy()
// V9: saves are format 9 (save.v). Older ones are not migrated: they stay in storage but are never listed or loaded,
// and the title tells the player to start a new colony (oldLive()).
import type { Flow } from '../../flow';
import { makePlanet } from '../../world/planet';
import { noteSaved } from './services';

const SK = 'oddworld.save', IDX = 'oddworld.slots';
/** the save format this build writes and reads (flow.ts persist / loadSave) */
export const SAVE_V = 9;
const SLOT = (id: string) => 'oddworld.slot.' + id, THUMB = (id: string) => 'oddworld.thumb.' + id;
export interface SlotMeta {
  /** the save format (SAVE_V) */
  v?: number;
  id: string; run: number; planet: number; world: string;
  /** the settlement (or 'The landing site' before the first one is founded) */
  place: string; tier: string;
  created: number; saved: number;
  /** seconds of play (the empire's clock) */
  played: number;
  settlements: number; population: number; buildings: number; landings: number;
  /** the difficulty multiplier x100 (src/ui/title/newgame.ts) */
  difficulty: number;
  thumb: boolean;
}
interface SaveLike { v?: number; planet: number; landings: number; run: { seed: number; flags?: Record<string, number>; empire?: unknown } }
interface EmpireLike { t?: number; live?: number; seat?: number; settlements?: { id: number; name: string; tier: string; pop: number; buildings: number }[] }

const read = <T>(k: string, d: T): T => { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch { return false; } };

export function listSlots(): SlotMeta[] { return read<SlotMeta[]>(IDX, []).filter((m) => m && typeof m.id === 'string' && m.v === SAVE_V).sort((a, b) => b.saved - a.saved); }
export function latestSlot(): SlotMeta | null { return listSlots()[0] ?? null; }
export function thumbOf(id: string): string | null { try { return localStorage.getItem(THUMB(id)); } catch { return null; } }
const idOf = (s: SaveLike) => `${s.run.seed}-${Math.round(Number(s.run.flags?.['meta.created'] ?? 0))}`;

function metaOf(s: SaveLike, prev?: SlotMeta): SlotMeta {
  const e = (s.run.empire ?? null) as EmpireLike | null;
  const set = e?.settlements ?? [];
  const live = set.find((x) => x.id === e?.live) ?? set.find((x) => x.id === e?.seat) ?? set[0];
  let world = prev?.world ?? '';
  if (!world || prev?.planet !== s.planet) { try { world = makePlanet(s.planet).name; } catch { world = 'Unknown world'; } }
  const created = Number(s.run.flags?.['meta.created'] ?? 0) * 1000 || prev?.created || Date.now();
  return {
    v: s.v, id: idOf(s), run: s.run.seed, planet: s.planet, world,
    place: live?.name ?? (s.landings > 0 ? 'The crash site' : 'The landing site'), tier: live?.tier ?? (s.landings > 0 ? 'outpost' : 'site'),
    created, saved: Date.now(), played: Math.round(Number(e?.t ?? 0)),
    settlements: set.length, population: set.reduce((a, x) => a + (Number(x.pop) || 0), 0), buildings: set.reduce((a, x) => a + (Number(x.buildings) || 0), 0),
    landings: s.landings, difficulty: Number(s.run.flags?.['difficulty'] ?? 100) || 100, thumb: prev?.thumb ?? false,
  };
}
function putMeta(m: SlotMeta) { const all = read<SlotMeta[]>(IDX, []).filter((x) => x.id !== m.id); all.push(m); write(IDX, all); }

/** a 320 x 180 JPEG of what the engine shows right now (the game's frame; the DOM UI is not in it) */
function grab(flow: Flow): string | null {
  const e = flow.engine, s = e.screen;
  if (!s || (s as unknown as { isTitle?: boolean }).isTitle) return null;
  try {
    s.render(e.post, e.time);
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    const g = c.getContext('2d')!, cw = e.canvas.width, ch = e.canvas.height, k = Math.min(cw / 16, ch / 9);
    g.drawImage(e.canvas, (cw - k * 16) / 2, (ch - k * 9) / 2, k * 16, k * 9, 0, 0, 320, 180);
    // an all-black grab (a lost drawing buffer) is no picture
    const px = g.getImageData(0, 0, 320, 180).data; let lum = 0; for (let i = 0; i < px.length; i += 400) lum += px[i] + px[i + 1] + px[i + 2];
    if (lum < 200) return null;
    return c.toDataURL('image/jpeg', 0.74);
  } catch { return null; }
}

/** flow.persist calls this right after writing the live save: file it as its expedition's slot */
export function recordSlot(save: unknown, flow: Flow) {
  const s = save as SaveLike; if (!s?.run || s.v !== SAVE_V) return;
  if (!s.run.flags) s.run.flags = {};
  if (!s.run.flags['meta.created']) { const now = Math.round(Date.now() / 1000); s.run.flags['meta.created'] = now; if (flow.run) flow.run.flags['meta.created'] = now; write(SK, s); }
  const id = idOf(s), prev = read<SlotMeta[]>(IDX, []).find((x) => x.id === id);
  const m = metaOf(s, prev);
  write(SLOT(id), s);
  const shot = grab(flow);
  if (shot && write(THUMB(id), shot)) m.thumb = true;
  putMeta(m);
  noteSaved();
}
/** the live save, if the title has never filed it (saves from before MENU v8) */
export function ensureLegacy() {
  const s = read<SaveLike | null>(SK, null); if (!s?.run || s.v !== SAVE_V) return;
  const id = idOf(s);
  if (read<SlotMeta[]>(IDX, []).some((x) => x.id === id && x.v === SAVE_V)) return;
  const m = metaOf(s); m.saved = Number(s.run.flags?.['meta.saved'] ?? 0) * 1000 || Date.now() - 60000;
  write(SLOT(id), s); putMeta(m);
}
/** make the slot the live save (then flow.loadSave() reads it) */
export function loadSlot(id: string): boolean {
  const data = (() => { try { return localStorage.getItem(SLOT(id)); } catch { return null; } })();
  if (!data) return false;
  return write(SK, data);
}
export function deleteSlot(id: string) {
  const live = read<SaveLike | null>(SK, null);
  if (live?.run && idOf(live) === id) write(SK, null);
  write(SLOT(id), null); write(THUMB(id), null);
  write(IDX, read<SlotMeta[]>(IDX, []).filter((x) => x.id !== id));
}
/** is there a live (format 9) save to CONTINUE */
export function hasLive(): boolean { const s = read<SaveLike | null>(SK, null); return !!s?.run && s.v === SAVE_V; }
/** a live save from an older ODDWORLD (before V9): the title asks for a new colony */
export function oldLive(): boolean { const s = read<SaveLike | null>(SK, null); return !!s?.run && s.v !== SAVE_V; }
/** the live save's slot id */
export function liveId(): string | null { const s = read<SaveLike | null>(SK, null); return s?.run && s.v === SAVE_V ? idOf(s) : null; }

// ------------------------------------------------------------------ words
export function playedText(s: number): string {
  if (!s) return 'Not yet landed';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${Math.max(1, m)} min`;
}
export function agoText(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400); if (d < 14) return `${d} day${d === 1 ? '' : 's'} ago`;
  return new Date(ms).toISOString().slice(0, 10);
}
export function dateText(ms: number): string {
  const d = new Date(ms), M = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${String(d.getDate()).padStart(2, '0')} ${M[d.getMonth()]} ${d.getFullYear()}  ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
