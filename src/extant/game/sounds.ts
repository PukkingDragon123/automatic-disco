// EXTANT's sound events, mapped onto recorded CC0 samples the repo already ships and credits (CREDITS.md): bites,
// tearing and gulps from the slime and mud sets, blows and falls from the hit and thud sets, flies from the bug set.
// The size of the animal sets the pitch (k: bigger = lower), as for every recorded sound in src/audio.
import { defineSfx } from '../../audio/audio';

const G = 'sfx/game/', n = (b: string, c: number) => Array.from({ length: c }, (_, i) => `${G}${b}${i + 1}`);
defineSfx({
  'ex-bite': { f: n('squelch_', 4), g: 0.6, e: 0.6, j: 0.08, l: n('ab_snap_', 2), lg: 0.25, w: 0.1 },
  'ex-tear': { f: n('squelch_', 4), g: 0.85, r: 0.78, e: 0.6, j: 0.06, w: 0.12 },
  'ex-gulp': { f: n('squelch_', 4), g: 0.35, r: 1.35, e: 0.5, j: 0.1 },
  'ex-hit': { f: n('hit_', 4), g: 0.8, e: 0.6, j: 0.06, w: 0.12 },
  'ex-thud': { f: n('ab_thud_', 3), g: 0.85, e: 0.5, j: 0.06, w: 0.18 },
  'ex-whoosh': { f: n('ab_whoosh_', 3), g: 0.45, e: 0.4, j: 0.08 },
  'ex-death': { f: n('die_', 4), g: 0.45, e: 0.55, w: 0.22 },
  'ex-hatch': { f: n('crack_', 4), g: 0.4, r: 1.5, j: 0.1, l: n('call_s_', 5), lg: 0.14, lr: 1.6 },
  'ex-poop': { f: n('squelch_', 4), g: 0.45, r: 0.66, e: 0.4, j: 0.08 },
  'ex-vomit': { f: n('ab_vomit_', 1), g: 0.6, e: 0.4, j: 0.06 },
  'ex-drink': { f: n('ab_bubble_', 1), g: 0.35, r: 0.8, e: 0.3, j: 0.12 },
  'ex-flies': { f: n('bug_buzz_', 2), g: 0.2, j: 0.1 },
});
