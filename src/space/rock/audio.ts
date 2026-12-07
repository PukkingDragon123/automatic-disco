// MERIDIAN's sound (recorded files only, V9 rule): one-shots from public/sfx (picks, rock breaking, welding, the
// fabricator's servos, alarms) placed by distance from the camera's focus, a low room-tone loop under the base, and the
// UI kit's recorded clicks for the interface. WebAudio only mixes and pans; nothing is synthesised.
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

/** sound names -> recorded variants (paths under public/, no extension) */
export const SFX = {
  pick: ['sfx/res/rockhit_1', 'sfx/res/rockhit_2', 'sfx/res/rockhit_3'],
  crack: ['sfx/game/crack_1', 'sfx/game/crack_2', 'sfx/game/crack_3', 'sfx/game/crack_4'],
  breakIce: ['sfx/cine/glass_1', 'sfx/cine/glass_2'],
  weld: ['sfx/game/zap_1', 'sfx/game/zap_2', 'sfx/game/zap_3'],
  hammer: ['sfx/ui/metalhit_1', 'sfx/ui/metalhit_2', 'sfx/ui/metalhit_3', 'sfx/ui/metalhit_4'],
  built: ['sfx/game/build_1', 'sfx/game/build_2', 'sfx/game/build_3'],
  place: ['sfx/game/hit_3', 'sfx/game/hit_4'],
  plop: ['sfx/res/plop_1', 'sfx/res/plop_2'],
  dump: ['sfx/res/metalfall_1'],
  servo: ['sfx/cine/servo_1', 'sfx/cine/servo_2', 'sfx/cine/servo_3'],
  relay: ['sfx/cine/relay_1', 'sfx/cine/relay_2', 'sfx/cine/relay_3', 'sfx/cine/relay_4'],
  chime: ['sfx/cine/chime_1'],
  sting: ['sfx/cine/sting_1', 'sfx/cine/sting_2'],
  dark: ['sfx/cine/stingdark_1', 'sfx/cine/stingdark_2'],
  klaxon: ['sfx/cine/klaxon_1'],
  alarm: ['sfx/game/alarm_1'],
  cough: ['sfx/game/ab_cough_1', 'sfx/game/ab_cough_2', 'sfx/game/ab_cough_3'],
  hiss: ['sfx/cine/steam_1', 'sfx/cine/steam_2', 'sfx/cine/steam_3'],
  beep: ['sfx/cine/beep_1', 'sfx/cine/beep_2', 'sfx/cine/beep_3'],
  door: ['sfx/cine/clamp_1', 'sfx/cine/clamp_2'],
  launch: ['sfx/cine/launch_1'],
  whoosh: ['sfx/cine/whoosh_1', 'sfx/cine/whoosh_2', 'sfx/cine/whoosh_3'],
  type: ['sfx/cine/type_1', 'sfx/cine/type_2', 'sfx/cine/type_3', 'sfx/cine/type_4'],
} as const;
export type SfxName = keyof typeof SFX;

const lastAt = new Map<string, number>();
/** play a named sound; `dist` in metres from the camera's focus fades it (0 = at the ear); `gap` limits repeats */
export function sfx(name: SfxName, o: { vol?: number; rate?: number; dist?: number; gap?: number } = {}) {
  const c = context(); if (!c || !out) return;
  const now = c.currentTime, gap = o.gap ?? 0.05;
  if ((lastAt.get(name) ?? -9) > now - gap) return;
  lastAt.set(name, now);
  const fall = o.dist === undefined ? 1 : Math.max(0, 1 - o.dist / 60) ** 1.5;
  const v = (o.vol ?? 1) * fall * settings.sfx * settings.master;
  if (v < 0.01) return;
  bank.play(pick(SFX[name], name), out, { vol: v, rate: (o.rate ?? 1) * jit(0.08) });
}
export function preloadSfx() { context(); bank.preload(Object.values(SFX).flat()); }

let amb: { stop(f?: number): void; gain: GainNode } | null = null;
/** the base's room tone (machinery through rock) while the base screen is up */
export function ambience(on: boolean, which: 'room' | 'drone' = 'room') {
  const c = context(); if (!c || !out) return;
  if (on && !amb) amb = bank.loop(`sfx/amb/${which}`, out, { vol: 0.22 * settings.sfx * settings.master });
  if (!on && amb) { amb.stop(1.2); amb = null; }
}
