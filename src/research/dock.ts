// The main dock and the PATH (V9 1): BUILD, BEASTS, LAB and PATH stand in the dock from the start, greyed and locked
// until the PATH opens them (dock:<id>); TROOPS is HIDDEN until the Guard job is on the PATH. The PATH slot opens the
// PATH board; a newly opened slot plays its reveal (src/research/ui/reveal.ts) and lands in the dock. The dock is the
// UI CORE agent's (`game.dock` / `window.__dock`: register, lock, badge, setOn).
import type { Game } from '../game/game';
import type { Path } from './path';
import { anyG } from './util';
import { DOCK_IDS } from './path';
import { revealDock } from './ui/reveal';
import { SkillTree, openTree } from './ui/tree';
import { pop } from '../ui/kit/juice';

interface Ctx { close?(after?: () => void): Promise<void> }
interface Dock { register(id: string, open: (ctx: Ctx) => unknown): void; lock?(id: string, on: boolean): void; badge?(id: string, n: number | string | null): void; setOn?(id: string, on: boolean): void; icon?(id: string): HTMLElement | null }
/** slots that do not stand in the dock at all until they open */
const HIDDEN = new Set(['troops']);
export function hookDock(g: Game, unlocks: Path) {
  const G = anyG(g);
  let hooked: Dock | null = null;
  const locked = new Map<string, boolean>();
  const shown = new Set<string>();
  /** slots whose reveal has not played yet: they stay locked until it lands */
  const waiting = new Set<string>();
  const dock = (): Dock | null => G.dock ?? (window as unknown as { __dock?: Dock }).__dock ?? null;
  const apply = () => {
    const d = dock(); if (!d) return;
    if (d !== hooked) {
      hooked = d; locked.clear();
      d.register('path', (ctx: Ctx) => { if (!SkillTree.current) openTree(G, G.engine, ctx.close ? (after) => ctx.close!(after) : undefined); });
    }
    // a slot not open yet stands in the dock greyed and locked (its tooltip names the PATH row that opens it); TROOPS
    // stays out of the dock until the Guard job; one whose reveal is flying in keeps its place, unseen
    for (const id of DOCK_IDS) {
      const has = unlocks.has('dock:' + id), wait = waiting.has(id), on = !has || wait;
      const st = !has ? 'locked' : wait ? 'wait' : 'here';
      if (locked.get(id) !== on) { locked.set(id, on); try { d.lock?.(id, on); } catch (e) { console.error('dock lock', id, e); } }
      const el = d.icon?.(id) ?? (document.querySelector(`[data-dock="${id}"]`) as HTMLElement | null);
      if (el && el.dataset.u7 !== st) { const was = el.dataset.u7; el.dataset.u7 = st; const bay = (el.closest('[data-bay]') as HTMLElement | null) ?? el; bay.style.display = st === 'locked' && HIDDEN.has(id) ? 'none' : ''; el.style.visibility = st === 'wait' ? 'hidden' : ''; if (st === 'here' && shown.has(id) && was !== 'here') pop(el, 1.4); shown.add(id); }
    }
  };
  const reveal = (slot: string) => {
    waiting.add(slot); apply();
    void revealDock(slot, () => { waiting.delete(slot); apply(); try { dock()?.badge?.(slot, '!'); } catch { /* old dock */ } setTimeout(() => { try { dock()?.badge?.(slot, null); } catch { /* old dock */ } }, 6000); });
  };
  // learned outside the tree (a quest handed it over): the reveal plays now; inside the tree it waits for the close
  g.on('dock-unlock', (d: { slot: string }) => { if (!SkillTree.current) reveal(d.slot); else { waiting.add(d.slot); } });
  g.on('dock-reveal', (d: { slots: string[] }) => { for (const s of d.slots) reveal(s); });
  G.update$?.push(() => apply());
  apply();
  return { apply, reveal };
}
