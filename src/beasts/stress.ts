// BEASTS (V9 2.4): the rogue meter. Stress 0-100 climbs 4/min per need in the red; with none in the red it falls
// 6/min, 8/min with comfort above the expectation. 50 uneasy (-20% work); 80 about to break; the alert fires when
// the episode is 60 s away (ETA at the current climb), and an episode never starts sooner than 60 s after its alert
// (the meter holds at the top until then). 100: a rogue episode of 45-90 s (the job's own behaviour), then catharsis:
// stress 30 and 4 minutes of immunity (the meter cannot climb). Docile shifts every threshold +15, Volatile -15 (the
// meter tops out at the shifted rogue threshold). The N3 Inhibitor turns an episode into a 2 minute sulk; an untamed
// beast, or a tame N0 beast without a job, escapes instead. A new catch starts at 60.
// Overjoyed: none in the red and comfort at least the expectation +20 for 5 minutes gives a 10%/min chance of the
// job's bonus. Times are seconds of game time at 1x.
import type { Rand } from '../core/rand';

export const STRESS = {
  climb: 4, fall: 6, fallComfort: 2,
  uneasy: 50, brk: 80, rogue: 100, shift: 15,
  alert: 60,
  episode: [45, 90] as [number, number], sulk: 120,
  catharsis: 30, immunity: 240,
  catch: 60,
  uneasyWork: 0.8,
  joyAfter: 300, joyPerMin: 0.1, joyMargin: 20,
};
export type Phase = 'calm' | 'uneasy' | 'breaking' | 'rogue' | 'sulk' | 'escaped';
export interface Stress {
  v: number; phase: Phase;
  /** when the pre-alert fired (null: none pending) */
  alertAt: number | null;
  /** the current episode or sulk ends at */
  until: number;
  immuneUntil: number;
  /** seconds the overjoy conditions have held; the bonus runs until joyUntil */
  joyT: number; joyUntil: number;
  episodes: number;
}
export const freshStress = (v = 0): Stress => ({ v, phase: 'calm', alertAt: null, until: 0, immuneUntil: 0, joyT: 0, joyUntil: 0, episodes: 0 });
export interface Thresholds { uneasy: number; brk: number; rogue: number }
export function thresholds(temper: 'docile' | 'volatile' | null): Thresholds {
  const k = temper === 'docile' ? STRESS.shift : temper === 'volatile' ? -STRESS.shift : 0;
  return { uneasy: STRESS.uneasy + k, brk: STRESS.brk + k, rogue: STRESS.rogue + k };
}
export interface StressIn {
  /** needs in the red; comfort above the expectation; comfort at least the expectation + 20 */
  reds: number; comfortAbove: boolean; joyful: boolean;
  temper: 'docile' | 'volatile' | null;
  /** an N3 Inhibitor is installed; the beast escapes instead (untamed, or N0 without a job) */
  inhibitor: boolean; escapes: boolean;
  /** the overjoyed bonus's length (s; 0 an instant gift): the job's */
  joyDur: number;
}
export type StressEvent =
  | { k: 'uneasy' } | { k: 'calm' } | { k: 'breaking' } | { k: 'alert'; eta: number } | { k: 'alertOff' }
  | { k: 'rogue'; dur: number } | { k: 'rogueEnd' } | { k: 'sulk'; dur: number } | { k: 'sulkEnd' } | { k: 'escape' }
  | { k: 'overjoyed' } | { k: 'joyEnd' };

/** the climb or fall per second right now */
export function rate(s: Stress, i: StressIn, now: number): number {
  if (i.reds > 0) return now < s.immuneUntil ? 0 : (STRESS.climb * i.reds) / 60;
  return -(STRESS.fall + (i.comfortAbove ? STRESS.fallComfort : 0)) / 60;
}
/** advance dt seconds (call with small steps, <= 1 s, for exact timings) */
export function tickStress(s: Stress, i: StressIn, now: number, dt: number, r: Rand): StressEvent[] {
  const ev: StressEvent[] = [];
  if (s.phase === 'escaped') return ev;
  const T = thresholds(i.temper);
  // an episode or a sulk runs its time, then catharsis
  if (s.phase === 'rogue' || s.phase === 'sulk') {
    if (now + dt >= s.until) {
      ev.push({ k: s.phase === 'rogue' ? 'rogueEnd' : 'sulkEnd' });
      s.phase = 'calm'; s.v = STRESS.catharsis; s.immuneUntil = s.until + STRESS.immunity; s.alertAt = null;
    }
    return ev;
  }
  const t = now + dt, k = rate(s, i, now);
  s.v = Math.max(0, Math.min(T.rogue, s.v + k * dt));
  // the pre-alert: when the top is a minute away at the current climb (or reached without one)
  if (s.alertAt === null && s.v >= T.brk && k > 0 && ((T.rogue - s.v) / k <= STRESS.alert || s.v >= T.rogue)) { s.alertAt = t; ev.push({ k: 'alert', eta: STRESS.alert }); }
  if (s.alertAt !== null && s.v < T.brk) { s.alertAt = null; ev.push({ k: 'alertOff' }); }
  // the top: an episode once the alert is a minute old
  if (s.v >= T.rogue && s.alertAt !== null && t - s.alertAt >= STRESS.alert - 1e-6) {
    s.episodes++;
    if (i.escapes) { s.phase = 'escaped'; ev.push({ k: 'escape' }); return ev; }
    if (i.inhibitor) { s.phase = 'sulk'; s.until = t + STRESS.sulk; ev.push({ k: 'sulk', dur: STRESS.sulk }); }
    else { const dur = Math.round(STRESS.episode[0] + r.next() * (STRESS.episode[1] - STRESS.episode[0])); s.phase = 'rogue'; s.until = t + dur; ev.push({ k: 'rogue', dur }); }
    s.joyT = 0; s.joyUntil = 0;
    return ev;
  }
  const ph: Phase = s.v >= T.brk ? 'breaking' : s.v >= T.uneasy ? 'uneasy' : 'calm';
  if (ph !== s.phase) {
    if (ph === 'breaking') ev.push({ k: 'breaking' });
    else if (ph === 'uneasy' && s.phase === 'calm') ev.push({ k: 'uneasy' });
    else if (ph === 'calm') ev.push({ k: 'calm' });
    s.phase = ph;
  }
  // overjoyed: five minutes of joy, then a 10%/min chance
  if (s.joyUntil > 0 && t >= s.joyUntil) { s.joyUntil = 0; ev.push({ k: 'joyEnd' }); }
  if (i.reds === 0 && i.joyful && s.joyUntil === 0) {
    const before = s.joyT; s.joyT += dt;
    const over = s.joyT - Math.max(before, STRESS.joyAfter);
    if (over > 0 && r.next() < 1 - Math.pow(1 - STRESS.joyPerMin, over / 60)) { s.joyUntil = i.joyDur > 0 ? t + i.joyDur : 0; s.joyT = 0; ev.push({ k: 'overjoyed' }); }
  } else if (s.joyUntil === 0) s.joyT = 0;
  return ev;
}
export const isOverjoyed = (s: Stress, now: number) => s.joyUntil > now;
/** the work multiplier from the meter: 0 during an episode, a sulk or after escaping; -20% uneasy or breaking */
export const stressWork = (s: Stress) => (s.phase === 'rogue' || s.phase === 'sulk' || s.phase === 'escaped' ? 0 : s.phase === 'uneasy' || s.phase === 'breaking' ? STRESS.uneasyWork : 1);
