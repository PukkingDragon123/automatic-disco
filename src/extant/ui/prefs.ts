// The interface's own preferences and memory (per player, localStorage extant.ui1): the UI scale, whether key hints
// show, calmer motion, and which controls the player has learned (a hint fades once its key has been used a few
// times). Also the run the screens are looking at (the HUD sets it; the evolution tree reads quest progress from it).
import type { Game } from '../game/play';

export interface UiPrefs { scale: number; hints: boolean; calm: boolean; learned: Record<string, number> }
const KEY = 'extant.ui1', LEARN = 3;
const fresh = (): UiPrefs => ({ scale: 1, hints: true, calm: false, learned: {} });
function load(): UiPrefs {
  try { const raw = localStorage.getItem(KEY); if (raw) { const d = JSON.parse(raw); return { ...fresh(), ...d, learned: { ...(d.learned ?? {}) } }; } } catch { /* storage off */ }
  return fresh();
}
export const prefs: UiPrefs = load();
const subs = new Set<() => void>();
export function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage off */ } for (const f of subs) f(); }
export function onPrefs(f: () => void) { subs.add(f); return () => subs.delete(f); }
/** one more use of a control */
export function learn(k: string) {
  const n = (prefs.learned[k] ?? 0) + 1;
  if (n > LEARN + 1) return;
  prefs.learned[k] = n;
  if (n === LEARN) savePrefs(); else try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage off */ }
}
export const learned = (k: string) => !prefs.hints || (prefs.learned[k] ?? 0) >= LEARN;
export function forgetHints() { prefs.learned = {}; savePrefs(); }
/** the UI's zoom for this window: a 1280×720 layout, scaled with the window and the player's choice */
export function uiZoom() { const k = Math.min(innerWidth / 1280, innerHeight / 720); return Math.max(0.72, Math.min(2.2, k)) * prefs.scale; }

/** the run on screen (the HUD registers it), and how its last life ended as the epitaph said it (CENTURY repeats it) */
export const live: { game: Game | null; epitaph: string | null } = { game: null, epitaph: null };

/** a whole-screen page (the title, CENTURY, the evolution tree): a 1280×720 composition centred in the window and
 *  scaled to fit it, so every plate and diagram keeps its proportions; onFit runs after each rescale */
export class Stage {
  readonly root: HTMLElement; readonly box: HTMLElement; z = 1; onFit: (() => void) | null = null;
  private rz = () => this.fit();
  constructor(parent: HTMLElement, cls: string) {
    this.root = document.createElement('div'); this.root.className = `x-page ${cls}`; parent.appendChild(this.root);
    this.box = document.createElement('div'); this.box.className = 'x-stage'; this.root.appendChild(this.box);
    addEventListener('resize', this.rz); this.fit();
  }
  fit() {
    this.z = Math.max(0.5, Math.min(innerWidth / 1280, innerHeight / 720));
    this.box.style.setProperty('zoom', String(this.z));
    document.getElementById('ui')?.classList.toggle('x-calm', prefs.calm);
    this.onFit?.();
  }
  /** backing pixels per design pixel for a canvas on this page */
  get px() { return this.z * Math.min(2, devicePixelRatio || 1); }
  dispose() { removeEventListener('resize', this.rz); this.root.remove(); }
}
