// The fleet's sound (recorded files only, V9 rule; every file is already in public/sfx and credited): guns are the
// recorded impacts and metal hits pitched to calibre, missiles the launch and ignition takes, explosions the recorded
// booms and crunches, shield hits the zaps, the tractor its winch, the radio its squelch and static. Sounds are placed
// by distance from the camera's focus; a low engine room-tone runs under a battle and a radio bed under the star map.
import { Bank, pick, jit } from '../../audio/samples';
import { settings } from '../../settings';

let ctx: AudioContext | null = null, out: GainNode | null = null;
function context(): AudioContext | null {
  if (ctx) return ctx;
  try { ctx = new AudioContext({ latencyHint: 'interactive' }); out = ctx.createGain(); out.connect(ctx.destination); } catch { ctx = null; }
  if (ctx) {
    const wake = () => { void ctx?.resume(); };
    addEventListener('pointerdown', wake, { capture: true }); addEventListener('keydown', wake, { capture: true });
  }
  return ctx;
}
const bank = new Bank(context);

export const FSFX = {
  gun: ['sfx/ui/hit_1', 'sfx/ui/hit_2', 'sfx/ui/hit_3', 'sfx/ui/hit_4'],
  heavy: ['sfx/cine/impact_1', 'sfx/cine/impact_2'],
  pd: ['sfx/game/hit_1', 'sfx/game/hit_2'],
  launch: ['sfx/cine/launch_1', 'sfx/cine/ignite_1'],
  whoosh: ['sfx/cine/whoosh_1', 'sfx/cine/whoosh_2', 'sfx/cine/whoosh_3', 'sfx/cine/whoosh_4'],
  hull: ['sfx/ui/metalhit_1', 'sfx/ui/metalhit_2', 'sfx/ui/metalhit_3', 'sfx/ui/metalhit_4'],
  shield: ['sfx/game/zap_1', 'sfx/game/zap_2', 'sfx/game/zap_3'],
  shieldDown: ['sfx/cine/steam_1', 'sfx/cine/steam_2'],
  boom: ['sfx/cine/boom_1', 'sfx/cine/boom_2', 'sfx/cine/boom_3', 'sfx/cine/boom_4'],
  crunch: ['sfx/cine/crunch_1', 'sfx/cine/crunch_2'],
  ram: ['sfx/ui/metalslam_1', 'sfx/ui/metalslam_2'],
  tear: ['sfx/game/crack_1', 'sfx/game/crack_2', 'sfx/game/crack_3'],
  winch: ['sfx/ui/winch_1', 'sfx/ui/winch_2'],
  clank: ['sfx/res/metalfall_1', 'sfx/ui/metalclose_1', 'sfx/ui/metalclose_2'],
  radio: ['sfx/cine/rsquelch_1', 'sfx/cine/rsquelch_2', 'sfx/cine/rsquelch_3'],
  static: ['sfx/cine/static_1', 'sfx/cine/static_2'],
  klaxon: ['sfx/cine/klaxon_1'],
  sting: ['sfx/cine/sting_1', 'sfx/cine/sting_2'],
  dark: ['sfx/cine/stingdark_1', 'sfx/cine/stingdark_2'],
  chime: ['sfx/cine/chime_1'],
  thrust: ['sfx/cine/thrust_1', 'sfx/cine/thrust_2'],
  beep: ['sfx/cine/beep_1', 'sfx/cine/beep_2', 'sfx/cine/beep_3'],
  beephi: ['sfx/cine/beephi_1', 'sfx/cine/beephi_2'],
  relay: ['sfx/cine/relay_1', 'sfx/cine/relay_2', 'sfx/cine/relay_3', 'sfx/cine/relay_4'],
  servo: ['sfx/cine/servo_1', 'sfx/cine/servo_2', 'sfx/cine/servo_3'],
  clamp: ['sfx/cine/clamp_1', 'sfx/cine/clamp_2'],
  feed: ['sfx/cine/cardfeed_1', 'sfx/cine/cardfeed_2'],
  type: ['sfx/cine/type_1', 'sfx/cine/type_2', 'sfx/cine/type_3', 'sfx/cine/type_4'],
  built: ['sfx/game/build_1', 'sfx/game/build_2', 'sfx/game/build_3'],
} as const;
export type FSfx = keyof typeof FSFX;

const lastAt = new Map<string, number>();
/** play a named sound; `dist` (m from the camera's focus) fades it over `far`; `gap` limits repeats of the name */
export function fsfx(name: FSfx, o: { vol?: number; rate?: number; dist?: number; far?: number; gap?: number } = {}) {
  const c = context(); if (!c || !out) return;
  const now = c.currentTime, gap = o.gap ?? 0.04;
  if ((lastAt.get(name) ?? -9) > now - gap) return;
  const fall = o.dist === undefined ? 1 : Math.max(0, 1 - o.dist / (o.far ?? 420)) ** 1.4;
  const v = (o.vol ?? 1) * fall * settings.sfx * settings.master;
  if (v < 0.015) return;
  lastAt.set(name, now);
  bank.play(pick(FSFX[name], name), out, { vol: v, rate: (o.rate ?? 1) * jit(0.08) });
}
export function preloadFleetSfx() { context(); bank.preload(Object.values(FSFX).flat()); }

const beds = new Map<string, { stop(f?: number): void; gain: GainNode }>();
/** a looped bed: 'engine' under battles, 'radio' and 'drone' under the star map */
export function bed(name: 'engine' | 'radio' | 'drone', on: boolean, vol = 0.2) {
  const c = context(); if (!c || !out) return;
  const b = beds.get(name);
  if (on && !b) beds.set(name, bank.loop(`sfx/amb/${name}`, out, { vol: vol * settings.sfx * settings.master }));
  if (!on && b) { b.stop(1); beds.delete(name); }
}
export function bedsOff() { for (const k of [...beds.keys()]) bed(k as 'engine', false); }
