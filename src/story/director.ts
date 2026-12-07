// The event director, PHOEBE (V9 1): it watches the colony and rolls a random event weighted by the colony's state and
// the difficulty; then it plays the event's cinematic, pauses the colony for the decision, and applies the
// consequences. V9 pacing: NO threat before 1:45 of game time (CALM_UNTIL), and 5 minutes of calm after every big
// event (CALM_AFTER: the storm that takes Teo, a rival raid wave, every event it plays). Inside a calm Phoebe holds
// every threat she knows, the rival programmes' raid waves too (their wave timers wait for the calm to end). Teo's
// death is scripted by story/teo.ts (it calls trigger('fallen') after the beast hauls, 0:40 at the latest).
import type { Game } from '../game/game';
import { Stage } from './stage';
import { EVENTS, EVENT, type EventDef, type EvCtx } from './events';
import { FALLEN, killTeammates } from './fallen';

/** no random threat before 1:45 of game time */
export const CALM_UNTIL = 105 * 60;
/** quiet after a big event */
export const CALM_AFTER = 5 * 60;
import { choose } from './choice';
import * as E from './effects';
import { anyG, gtime } from '../research/util';
import { toast } from '../ui/kit';

export class Director {
  difficulty = 1;
  /** colony morale 0..100: the colony's own vitals when the pod is down, else the director's estimate */
  private ownMorale = 62;
  get morale() { const v = anyG(this.g)?.colony?.vitals?.morale; return typeof v === 'number' ? v : this.ownMorale; }
  set morale(n: number) { this.ownMorale = n; }
  busy = false;
  /** game time of the next roll */
  next = CALM_UNTIL;
  /** game time the current calm ends (1:45 at first, then 5 min after each big event): no threat lands before it */
  calmEnd = CALM_UNTIL;
  history: { id: string; t: number; choice: string }[] = [];
  done = new Set<string>();
  /** switch off random rolls (tests, the intro) */
  auto = true;
  private stage: Stage | null = null;
  private timers: { at: number; fn: () => void }[] = [];
  constructor(readonly g: Game) {
    const q = new URLSearchParams(location.search);
    if (q.has('noevents')) this.auto = false;
    // a rival raid wave is a big event too: 5 quiet minutes after it
    g.on('faction-wave', () => this.calm());
  }
  /** the colony's play clock (the PATH's: it runs on across saves; the world clock restarts with each session) */
  private now(): number { const P = anyG(this.g)?.path; return typeof P?.played === 'function' ? P.played() : gtime(this.g); }
  /** run fn after s seconds of game time */
  later(s: number, fn: () => void) { this.timers.push({ at: this.now() + s, fn }); }
  private get st() { return (this.stage ??= new Stage(this.g)); }

  /** quiet for s seconds from now (a big beat elsewhere: the storm, a raid) */
  calm(s = CALM_AFTER) { this.calmEnd = Math.max(this.calmEnd, this.now() + s); this.next = Math.max(this.next, this.calmEnd); }
  /** inside a calm no threat lands: the rival programmes' next raid wave waits for its end */
  private holdThreats(t: number) {
    // nothing lands on top of a scene: a rival programme's lander due now waits for the film to end (its touchdown
    // call on the radio would talk over the scene)
    if (document.body.classList.contains('cine-on')) {
      const F = anyG(this.g)?.factions, ft = F?.t;
      if (typeof ft === 'number') for (const p of [...(F.programmes ?? []), ...(F.expeditions ?? [])] as { state?: string; site?: { arrive?: number } }[]) if (p?.state === 'pending' && typeof p.site?.arrive === 'number' && p.site.arrive < ft + 3) p.site.arrive = ft + 3;
    }
    const hold = this.calmEnd - t; if (hold <= 0) return;
    for (const p of (anyG(this.g)?.factions?.programmes ?? []) as { waveT?: number }[]) if (p && typeof p.waveT === 'number' && p.waveT < hold) p.waveT = hold;
  }
  tick(dt: number) {
    if (dt <= 0) return;
    const t = this.now();
    for (let i = this.timers.length - 1; i >= 0; i--) if (t >= this.timers[i].at) { const k = this.timers[i]; this.timers.splice(i, 1); try { k.fn(); } catch (e) { console.error('director timer', e); } }
    this.holdThreats(t);
    if (this.busy || !this.auto) return;
    // never on top of another scene (the landing, a colony cinematic) or an open decision
    if (document.body.classList.contains('cine-on') || document.querySelector('.evc')) return;
    // morale drifts toward what the colony's state supports
    const ws = E.workers(this.g).length;
    this.ownMorale += ((ws ? 55 : 60) - this.ownMorale) * dt * 0.002;
    // V9 Phoebe: nothing before 1:45; and the colony's first lessons come first
    if (t < CALM_UNTIL) { this.next = Math.max(this.next, CALM_UNTIL); return; }
    if (t < this.next) return;
    const D = { morale: this.morale, difficulty: this.difficulty, t };
    const pool = EVENTS.map((e) => ({ e, w: this.recent(e.id) ? 0 : Math.max(0, e.weight(this.g, D)) })).filter((p) => p.w > 0);
    this.next = t + (300 + Math.random() * 240) / this.difficulty;
    if (!pool.length) return;
    let r = Math.random() * pool.reduce((s, p) => s + p.w, 0);
    for (const p of pool) { r -= p.w; if (r <= 0) { void this.run(p.e); return; } }
  }
  private recent(id: string) { return this.history.slice(-2).some((h) => h.id === id); }
  /** play an event now (debug, scripted beats) */
  trigger(id: string) { const e = id === 'fallen' ? FALLEN : EVENT[id]; if (e && !this.busy) void this.run(e); }

  async run(e: EventDef) {
    if (this.busy) return;
    if (e.once && this.done.has(e.id)) return;
    this.busy = true;
    const g = this.g, G = anyG(g), st = this.st;
    const x: EvCtx = { g, st, at: st.pod(), data: {} };
    let weather = false;
    try {
      e.setup?.(x);
      weather = e.id === 'storm' || e.id === 'fallen';
      G.emit?.('story-event', { id: e.id, phase: 'start' });
      await st.play((c) => e.cine(c, x), e.id, e.id !== 'fallen');
      if (e.id === 'fallen') { killTeammates(g, x.data.ids ?? []); this.done.add('fallen'); }
      if (e.noChoice) {
        this.history.push({ id: e.id, t: this.now(), choice: '' });
        G.emit?.('story-event', { id: e.id, choice: '', phase: 'end', data: x.data });
        if (e.once) this.done.add(e.id);
        return;
      }
      // the decision: the colony waits
      const was = G.paused; G.paused = true;
      document.body.classList.add('ev-on'); // the film grade holds through the decision
      const res = await choose({ kicker: e.kicker, title: e.title, brief: e.brief(x), options: e.options(x), stamp: e.id === 'fallen' ? 'THEIR LAST ORDERS' : undefined, still: st.still }, (o) => {
        const f = E.fx(g); const text = o.run(f);
        return { text, lines: f.out };
      });
      G.paused = was; document.body.classList.remove('ev-on');
      this.history.push({ id: e.id, t: this.now(), choice: res.key });
      G.emit?.('story-event', { id: e.id, choice: res.key, phase: 'end' });
      if (e.once) this.done.add(e.id);
    } catch (err) { console.error('event', e.id, err); }
    finally {
      if (weather) this.later(e.id === 'fallen' ? 40 : 150, () => G.climate?.force?.(null, null));
      this.busy = false;
      this.calm(Math.max(CALM_AFTER, 240 / this.difficulty));
    }
  }
  toJSON() { return { morale: this.ownMorale, next: this.next, calmEnd: this.calmEnd, history: this.history, done: [...this.done], difficulty: this.difficulty }; }
  load(d: any) {
    if (!d || typeof d !== 'object') return;
    this.morale = Number(d.morale ?? 62); this.next = Math.max(CALM_UNTIL, Number(d.next ?? CALM_UNTIL)); this.calmEnd = Math.max(CALM_UNTIL, Number(d.calmEnd ?? CALM_UNTIL)); this.history = Array.isArray(d.history) ? d.history : [];
    this.done = new Set(Array.isArray(d.done) ? d.done : []); this.difficulty = Number(d.difficulty ?? 1);
  }
  note(s: string) { toast(s, 'story', 5000); }
}
