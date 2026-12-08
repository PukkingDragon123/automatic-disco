// The lab scenes' recorded sounds (public/sfx, credited in CREDITS.md with the rest; never synthesized): registered
// on the game's mixer (audio/audio.ts defineSfx) under scn-* names, played with scSfx(name, volume).
import { defineSfx, sfx } from '../audio/audio';

const G = 'sfx/game/', U = 'sfx/ui/', S = 'sfx/res/';
const v = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
let done = false;
function init() {
  if (done) return; done = true;
  defineSfx({
    'scn-weld': { f: [G + 'weld_1'], g: 0.7, j: 0.05, w: 0.2 },
    'scn-zap': { f: v(G + 'zap_', 3), g: 0.6, j: 0.08, w: 0.2 },
    'scn-bubble': { f: [G + 'ab_bubble_1'], g: 0.5, j: 0.12, w: 0.25 },
    'scn-puff': { f: v(G + 'ab_puff_', 2), g: 0.7, j: 0.06, w: 0.2 },
    'scn-splash': { f: [S + 'splash_1'], g: 0.6, j: 0.06, w: 0.3 },
    'scn-hiss': { f: v(G + 'ab_hiss_', 2), g: 0.45, j: 0.06, w: 0.2 },
    'scn-clank': { f: v(G + 'clank_', 3), g: 0.7, j: 0.06, w: 0.25 },
    'scn-thunk': { f: v(G + 'thunk_', 4), g: 0.7, j: 0.05, w: 0.2 },
    'scn-slam': { f: v(U + 'metalslam_', 2), g: 0.75, j: 0.05, w: 0.3 },
    'scn-clink': { f: v(U + 'glassclink_', 3), g: 0.6, j: 0.08, w: 0.15 },
    'scn-chain': { f: v(U + 'chain_', 2), g: 0.5, j: 0.06, w: 0.2 },
    'scn-squelch': { f: v(G + 'squelch_', 4), g: 0.7, j: 0.08, w: 0.12 },
    'scn-pulse': { f: v(G + 'pulse_', 2), g: 0.55, j: 0.06, w: 0.35 },
    'scn-grow': { f: v(G + 'grow_', 3), g: 0.45, w: 0.2 },
    'scn-birth': { f: v(G + 'birth_', 2), g: 0.75, l: v(G + 'call_s_', 5), lg: 0.25, lr: 1.3, w: 0.15 },
    'scn-alarm': { f: [G + 'alarm_bell_1'], g: 0.35, w: 0.3 },
    'scn-creak': { f: v(U + 'creak_', 3), g: 0.5, j: 0.06, w: 0.2 },
  });
}
export type ScSfx = 'weld' | 'zap' | 'bubble' | 'puff' | 'splash' | 'hiss' | 'clank' | 'thunk' | 'slam' | 'clink' | 'chain' | 'squelch' | 'pulse' | 'grow' | 'birth' | 'alarm' | 'creak';
export function scSfx(name: ScSfx, vol = 1, k = 1) { init(); try { sfx('scn-' + name, k, vol); } catch { /* audio off */ } }
