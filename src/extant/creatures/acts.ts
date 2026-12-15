// What an animal does with its body, as offsets on a few pose channels over a short timeline (u 0..1). Every
// contract act (body.ts BodyAct) and the idles; `key` is where the act's promise resolves (bite: the jaws close; gulp:
// the throat swallows; poop: the dropping falls). Durations are for a 2.6 m animal: bigger ones move slower.
import type { BodyAct } from '../body';
import { sstep } from './rig';

export interface Chan {
  /** whole-neck pitch (+ = down) and yaw (+ = left), head pitch / yaw / roll, jaw opening (0..1) */
  neckP: number; neckY: number; headP: number; headY: number; headR: number; jaw: number;
  /** hips lowered (fraction of hip height), trunk pitch (+ = nose down) and roll */
  crouch: number; pitch: number; roll: number;
  /** tail pitch (+ = down) and yaw, the throat sac, display flush, quills raised, sac glow, arms reaching */
  tailP: number; tailY: number; sac: number; flush: number; quill: number; glow: number; arm: number;
  /** a wet-dog shake (amplitude) */
  shake: number;
}
export const chan = (): Chan => ({ neckP: 0, neckY: 0, headP: 0, headY: 0, headR: 0, jaw: 0, crouch: 0, pitch: 0, roll: 0, tailP: 0, tailY: 0, sac: 0, flush: 0, quill: 0, glow: 0, arm: 0, shake: 0 });
export const zero = (c: Chan) => { for (const k in c) (c as unknown as Record<string, number>)[k] = 0; return c; };

export type ActName = BodyAct | 'yawn' | 'scratch' | 'look' | 'alarm';
export interface ActDef { d: number; key: number; f: (u: number, c: Chan, k: number, t: number) => void }

const bump = (u: number, a: number, b: number, c: number, d: number) => sstep(a, b, u) * (1 - sstep(c, d, u));
const S = Math.sin, PI = Math.PI;

export const ACTS: Record<ActName, ActDef> = {
  // jaws wide, a lunge, the snap at the key
  bite: { d: 0.6, key: 0.52, f: (u, c, k) => {
    const open = sstep(0.05, 0.35, u) * (1 - sstep(0.44, 0.52, u));
    c.jaw = open * 0.95 * k;
    c.neckP = (-0.18 * bump(u, 0.0, 0.3, 0.3, 0.42) + 0.5 * bump(u, 0.34, 0.5, 0.6, 1)) * k;
    c.headP = 0.12 * bump(u, 0.35, 0.5, 0.6, 1) * k; c.pitch = 0.08 * bump(u, 0.35, 0.5, 0.6, 1) * k;
    c.crouch = 0.05 * bump(u, 0.05, 0.35, 0.5, 1) * k; c.arm = 0.8 * bump(u, 0.3, 0.5, 0.65, 1); c.quill = 0.4 * bump(u, 0, 0.3, 0.7, 1);
  } },
  // grip and wrench back, the head shaking
  tear: { d: 0.85, key: 0.58, f: (u, c, k) => {
    c.neckP = (0.45 * bump(u, 0, 0.18, 0.3, 0.55) - 0.3 * bump(u, 0.3, 0.58, 0.7, 1)) * k;
    c.headY = 0.22 * S(u * PI * 14) * bump(u, 0.25, 0.35, 0.55, 0.7) * k;
    c.pitch = -0.12 * bump(u, 0.3, 0.58, 0.7, 1) * k; c.crouch = 0.08 * bump(u, 0, 0.2, 0.7, 1);
    c.jaw = 0.12; c.arm = 0.6 * bump(u, 0, 0.2, 0.6, 1); c.tailP = -0.15 * bump(u, 0.3, 0.58, 0.7, 1);
  } },
  // head up, the throat works it down
  gulp: { d: 0.75, key: 0.78, f: (u, c, k) => {
    c.headP = -0.4 * bump(u, 0, 0.25, 0.75, 1) * k; c.neckP = -0.22 * bump(u, 0, 0.25, 0.75, 1) * k;
    c.jaw = 0.3 * bump(u, 0.1, 0.25, 0.4, 0.55); c.sac = 0.5 * bump(u, 0.45, 0.62, 0.7, 0.9);
  } },
  // muzzle down to the water, lapping, the head comes up to swallow
  drink: { d: 1.7, key: 0.82, f: (u, c, k) => {
    const dn = bump(u, 0, 0.25, 0.72, 0.9);
    c.neckP = (0.95 * dn - 0.15 * bump(u, 0.75, 0.85, 0.92, 1)) * k; c.headP = 0.3 * dn - 0.25 * bump(u, 0.75, 0.85, 0.92, 1);
    c.jaw = (0.12 + 0.1 * S(u * PI * 18)) * bump(u, 0.25, 0.3, 0.65, 0.72); c.crouch = 0.1 * dn; c.sac = 0.3 * bump(u, 0.78, 0.84, 0.9, 1);
  } },
  // cropping at the ground, small nips and pulls
  graze: { d: 1.5, key: 0.55, f: (u, c, k) => {
    const dn = bump(u, 0, 0.22, 0.75, 1);
    c.neckP = 0.95 * dn * k; c.headP = 0.25 * dn; c.jaw = 0.28 * Math.abs(S(u * PI * 7)) * bump(u, 0.2, 0.3, 0.6, 0.7);
    c.headY = 0.1 * S(u * PI * 3) * dn; c.headR = 0.12 * S(u * PI * 7) * bump(u, 0.3, 0.4, 0.6, 0.7); c.crouch = 0.06 * dn;
  } },
  // the contact call: head up, sac swells, crest flushes
  call: { d: 1.3, key: 0.86, f: (u, c, k) => {
    const b = bump(u, 0, 0.2, 0.8, 1);
    c.headP = -0.4 * b * k; c.neckP = -0.2 * b; c.jaw = 0.55 * bump(u, 0.2, 0.3, 0.75, 0.85) * k;
    c.sac = 0.8 * bump(u, 0.15, 0.3, 0.8, 0.95) * k; c.flush = b; c.quill = 0.7 * b; c.glow = 0.6 * bump(u, 0.2, 0.3, 0.8, 0.95) * k; c.tailP = -0.08 * b;
  } },
  // a threat: down and forward, then the full roar, every display out
  roar: { d: 1.9, key: 0.72, f: (u, c, k, t) => {
    const wind = bump(u, 0, 0.18, 0.22, 0.32), r = bump(u, 0.22, 0.32, 0.78, 0.95);
    c.crouch = (0.12 * wind + 0.05 * r) * k; c.neckP = (0.35 * wind + 0.05 * r) * k; c.headP = (0.1 * wind - 0.2 * r) * k;
    c.jaw = r * k; c.headY = 0.06 * S(t * 31) * r; c.shake = 0.15 * r * k; c.pitch = 0.06 * r - 0.05 * wind;
    c.quill = bump(u, 0, 0.2, 0.85, 1); c.flush = bump(u, 0, 0.2, 0.85, 1); c.sac = r * k; c.glow = r * k; c.tailP = -0.18 * r; c.arm = 0.4 * r;
  } },
  // nose down and forward, quick sniffs
  sniff: { d: 1.4, key: 0.9, f: (u, c, k) => {
    const b = bump(u, 0, 0.2, 0.8, 1);
    c.neckP = 0.55 * b * k; c.headP = 0.18 * b + 0.045 * S(u * PI * 16) * b; c.headY = 0.25 * S(u * PI * 2) * b; c.crouch = 0.04 * b;
  } },
  // courtship: the full display, a bow, the head bobbing; nothing more is shown
  mate: { d: 2.6, key: 0.9, f: (u, c, k) => {
    const b = bump(u, 0, 0.15, 0.85, 1);
    c.quill = b; c.flush = b; c.sac = 0.5 * b * k; c.glow = 0.4 * b; c.neckP = (0.15 + 0.2 * S(u * PI * 8)) * b; c.headP = -0.1 * b;
    c.crouch = 0.1 * b; c.tailP = -0.2 * b; c.tailY = 0.2 * S(u * PI * 4) * b;
  } },
  lie: { d: 1.3, key: 0.95, f: () => { /* the persistent lying posture does it */ } },
  sleep: { d: 1.7, key: 0.95, f: () => { /* lying, head tucked: the persistent posture */ } },
  // squat, tail up, the dropping falls at the key
  poop: { d: 1.5, key: 0.6, f: (u, c) => {
    const b = bump(u, 0, 0.25, 0.75, 1);
    c.crouch = 0.16 * b; c.tailP = -0.45 * b; c.pitch = -0.06 * b; c.neckP = -0.08 * b;
  } },
  // a shake from the head down to the tail
  shake: { d: 1.15, key: 0.95, f: (u, c, k, t) => {
    const e = bump(u, 0, 0.12, 0.7, 1), w = t * 34;
    c.headR = 0.45 * S(w) * bump(u, 0, 0.1, 0.45, 0.65) * k; c.neckY = 0.12 * S(w - 0.6) * bump(u, 0, 0.15, 0.5, 0.7);
    c.roll = 0.16 * S(w - 1.3) * bump(u, 0.15, 0.3, 0.7, 0.85) * k; c.tailY = 0.35 * S(w - 2.2) * bump(u, 0.3, 0.45, 0.85, 1);
    c.quill = e; c.shake = 0.5 * e; c.crouch = 0.04 * e;
  } },
  // heaving, head low, the stomach comes up at the key
  vomit: { d: 1.7, key: 0.72, f: (u, c, k) => {
    const b = bump(u, 0, 0.15, 0.85, 1), heave = Math.max(0, S(u * PI * 6)) * bump(u, 0.1, 0.2, 0.65, 0.72);
    c.neckP = 0.6 * b * k; c.headP = 0.2 * b; c.jaw = 0.3 * heave + 0.8 * bump(u, 0.62, 0.7, 0.8, 0.9);
    c.crouch = 0.08 * heave + 0.05 * b; c.pitch = 0.08 * heave; c.sac = 0.3 * heave;
  } },
  // idles
  yawn: { d: 2.2, key: 0.9, f: (u, c) => {
    const b = bump(u, 0.05, 0.35, 0.65, 0.9);
    c.jaw = b; c.headP = -0.35 * b; c.neckP = -0.12 * b; c.headR = 0.1 * b; c.quill = 0.3 * b;
  } },
  scratch: { d: 1.9, key: 0.9, f: (u, c, k, t) => {
    const b = bump(u, 0, 0.2, 0.8, 1);
    c.arm = b * (0.9 + 0.25 * S(t * 26)); c.headR = 0.3 * b; c.neckY = 0.3 * b; c.neckP = 0.25 * b; c.headP = 0.15 * b;
  } },
  look: { d: 2.4, key: 0.9, f: (u, c, k) => {
    c.neckY = 0.9 * k * bump(u, 0, 0.2, 0.45, 0.6) - 0.8 * k * bump(u, 0.45, 0.6, 0.8, 1); c.headP = -0.1 * bump(u, 0, 0.2, 0.8, 1);
  } },
  // hit or startled: display up, a flinch of the head
  alarm: { d: 0.9, key: 0.3, f: (u, c) => {
    const b = bump(u, 0, 0.05, 0.4, 1);
    c.quill = b; c.flush = 0.8 * b; c.neckP = -0.2 * b; c.headP = -0.1 * b; c.jaw = 0.25 * bump(u, 0, 0.05, 0.2, 0.4);
  } },
};
