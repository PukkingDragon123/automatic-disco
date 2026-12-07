// game.quests: Teo's lessons (data: questData.ts). Quests start from a chain (`next`) or when their `after` condition
// holds; their steps count game events or read levels (the PATH's steps, rooms, the herd); finishing pays NOTHING (V9:
// no quest rewards) and the giver says their line on the subtitle strip. The tracker (src/story/tracker.ts) shows them.
//   active()            the running quests, newest first
//   done(id)            finished
//   progress(id)        [steps done, steps]
//   start(id)           offer a quest now (story beats, tests)
//   hit(kind, n?)       count a step kind from anywhere: quests.hit('decor:photo')
//   on('start' | 'step' | 'done', fn({ id, q }))
import type { Game } from '../game/game';
import { QUESTS, QUEST, type QuestDef } from './questData';
import { anyG } from '../research/util';
import { herdOf, ROWS, STEP_NEED, type StepKey } from '../research/path';
import { roomsOf } from '../rooms/system';

type Ev = 'start' | 'step' | 'done';
interface Live { id: string; n: number[]; t: number }

export class Quests {
  private live = new Map<string, Live>();
  private fin = new Set<string>();
  private fns: Record<string, ((d: any) => void)[]> = {};
  /** story beats seen (after.event): 'teo-dead' */
  readonly events = new Set<string>();
  /** the line-speaker (src/social): set by the installer */
  say: ((who: string, lines: string[]) => void) | null = null;
  constructor(readonly g: Game | null) {}
  on(ev: Ev, fn: (d: any) => void) { (this.fns[ev] ??= []).push(fn); return () => { const a = this.fns[ev]; const i = a?.indexOf(fn) ?? -1; if (i >= 0) a!.splice(i, 1); }; }
  private emit(ev: Ev, d: any) { for (const f of this.fns[ev] ?? []) { try { f(d); } catch (e) { console.error('quests', ev, e); } } anyG(this.g!)?.emit?.('quest', { ...d, phase: ev }); }

  active(): { q: QuestDef; n: number[] }[] { return [...this.live.values()].sort((a, b) => b.t - a.t).map((l) => ({ q: QUEST[l.id], n: l.n })); }
  isActive(id: string) { return this.live.has(id); }
  done(id: string) { return this.fin.has(id); }
  progress(id: string): [number, number] {
    const q = QUEST[id]; if (!q) return [0, 1];
    if (this.fin.has(id)) return [q.steps.length, q.steps.length];
    const l = this.live.get(id); if (!l) return [0, q.steps.length];
    return [q.steps.filter((s, i) => l.n[i] >= (s.n ?? 1)).length, q.steps.length];
  }
  start(id: string) {
    const q = QUEST[id]; if (!q || this.fin.has(id) || this.live.has(id)) return;
    this.live.set(id, { id, n: q.steps.map(() => 0), t: performance.now() + this.live.size });
    this.emit('start', { id, q });
    this.say?.(q.giver, q.start);
    this.poll(); // a step may already hold (data in hand, a bond already close)
  }
  /** count a step kind for every running quest that wants it */
  hit(kind: string, n = 1) {
    for (const l of [...this.live.values()]) {
      const q = QUEST[l.id]; let moved = false;
      q.steps.forEach((s, i) => {
        const need = s.n ?? 1;
        if (l.n[i] >= need) return;
        // a step before this one must be done first (steps run in order)
        if (q.steps.slice(0, i).some((p, j) => l.n[j] < (p.n ?? 1))) return;
        if (s.k === kind || (s.k === 'build' && kind.startsWith('build:'))) { l.n[i] = Math.min(need, l.n[i] + n); moved = true; }
      });
      if (moved) { this.emit('step', { id: l.id, q }); this.check(l); }
    }
  }
  /** steps that read a level rather than count an event */
  private set(kind: string, v: number) {
    for (const l of this.live.values()) {
      const q = QUEST[l.id]; let moved = false;
      q.steps.forEach((s, i) => { if (s.k === kind) { const nv = Math.min(s.n ?? 1, Math.floor(v)); if (nv !== l.n[i]) { l.n[i] = nv; moved = true; } } });
      if (moved) { this.emit('step', { id: l.id, q }); this.check(l); }
    }
  }
  private check(l: Live) {
    const q = QUEST[l.id];
    if (!q.steps.every((s, i) => l.n[i] >= (s.n ?? 1))) return;
    this.live.delete(l.id); this.fin.add(l.id);
    this.say?.(q.giver, q.done);
    this.emit('done', { id: l.id, q });
    for (const n of q.next ?? []) this.start(n);
  }
  /** polled each second: levels, orders, offers */
  poll() {
    const G = anyG(this.g!); if (!G) return;
    // levels: the PATH's lesson steps, the rooms standing, the herd
    const P = G.path;
    // a lesson step whose row waits its turn on the PATH (met early, banked) is not done for the lesson until the row
    // opens: the done line ("THE GENE LAB IS OPEN") never runs ahead of the unlock
    if (P?.steps) for (const k in P.steps) {
      const row = ROWS.findIndex((r) => 'step' in r.gate && r.gate.step === k);
      const shut = row >= 0 && P.rows && !P.rows.has(row);
      this.set('path:' + k, shut ? Math.min(P.steps[k], (STEP_NEED[k as StepKey] ?? 1) - 1) : P.steps[k]);
    }
    try {
      const R = this.g ? roomsOf(this.g) : null;
      if (R) { const by: Record<string, number> = {}; for (const r of R.set.list) { const t = r.type; if (t) by[t] = (by[t] ?? 0) + 1; } for (const l of this.live.values()) for (const st of QUEST[l.id].steps) if (st.k.startsWith('room:')) this.set(st.k, by[st.k.slice(5)] ?? 0); }
    } catch { /* rooms not up */ }
    const herd = herdOf(this.g);
    this.set('implant', herd.some((b) => (b.implants?.length ?? 0) > 0) ? 1 : 0);
    for (const l of this.live.values()) for (const st of QUEST[l.id].steps) if (st.k.startsWith('job:')) { const j = st.k.slice(4); this.set(st.k, herd.filter((b) => b.jobs?.includes(j)).length); }
    if (this.events.has('teo-dead') && herd.length) this.set('feed', herd.every((b) => (b.needs?.food ?? 100) >= 50) ? 1 : 0);
    // Teo is gone: a word or a gift still owed to him cannot be given, and his lessons must not stall on it
    if (this.events.has('teo-dead')) { this.set('talk:guide', 99); this.set('gift:guide', 99); }
    // offers that wait on a condition
    for (const q of QUESTS) {
      if (!q.after || this.fin.has(q.id) || this.live.has(q.id)) continue;
      const a = q.after;
      if (a.node && !P?.owns?.(a.node)) continue;
      if (a.quest && !this.fin.has(a.quest)) continue;
      if (a.event && !this.events.has(a.event)) continue;
      // chained quests wait for their chain
      if (QUESTS.some((p) => p.next?.includes(q.id) && !this.fin.has(p.id))) continue;
      this.start(q.id);
    }
  }
  /** a story beat happened (after.event) */
  beat(id: string) { this.events.add(id); this.poll(); }
  toJSON() { return { live: [...this.live.values()], fin: [...this.fin], events: [...this.events] }; }
  load(d: any) {
    if (!d || typeof d !== 'object') return;
    for (const id of Array.isArray(d.fin) ? d.fin : []) if (QUEST[id]) this.fin.add(id);
    for (const e of Array.isArray(d.events) ? d.events : []) this.events.add(String(e));
    for (const l of Array.isArray(d.live) ? d.live : []) if (l && QUEST[l.id] && !this.fin.has(l.id)) this.live.set(l.id, { id: l.id, n: QUEST[l.id].steps.map((_, i) => Number(l.n?.[i]) || 0), t: Number(l.t) || 0 });
  }
  get started() { return this.fin.size > 0 || this.live.size > 0; }
}
