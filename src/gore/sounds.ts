// GORE · SOUNDS. Recorded impact and splatter sounds only, all already in the game's library and credited in
// CREDITS.md (Freesound / OpenGameArt CC0): wet splats (nebulasnails "Wet Splat", rubberduck slime splash), a wet rip
// (minituffy "Long Wet Pepper Crunch with Rip"), bone crunches (cinevid "BreakingNeck", clif_creates "Bone Crunch"),
// slime squelches (rubberduck), body hits and thuds (rubberduck hits, the fauna thuds), the quill rattle and the spit
// of the fauna abilities (TheKingOfGeeks360, noahpardo).
import { defineSfx, sfx } from '../audio/audio';

const G = 'sfx/game/', C = 'sfx/cine/';
const v = (p: string, name: string, n: number, from = 1) => Array.from({ length: n }, (_, i) => `${p}${name}_${i + from}`);
let done = false;
export function registerGoreSounds() {
  if (done) return; done = true;
  defineSfx({
    'gore-splat': { f: v(C, 'splat', 2), g: 0.75, e: 0.35, j: 0.1, w: 0.12 },
    'gore-rip': { f: v(C, 'crunch', 1), g: 0.85, e: 0.3, j: 0.08, w: 0.15, l: v(G, 'squelch', 4), lg: 0.5, lr: 0.85 },
    'gore-crunch': { f: v(G, 'crack', 2), g: 0.8, e: 0.4, j: 0.08, w: 0.12 },
    'gore-squelch': { f: v(G, 'squelch', 4), g: 0.6, e: 0.5, j: 0.1, w: 0.08 },
    'gore-drip': { f: v(G, 'squelch', 4), g: 0.22, r: 1.6, j: 0.15 },
    'body-thud': { f: [...v(G, 'thunk', 4), ...v(G, 'ab_thud', 3)], g: 0.85, e: 0.45, j: 0.08, w: 0.2 },
    'body-hit': { f: v(G, 'hit', 4), g: 0.8, e: 0.5, j: 0.08, w: 0.1, l: v(G, 'squelch', 4), lg: 0.25, lr: 1.1 },
    'body-bite': { f: v(G, 'ab_snap', 2), g: 0.8, e: 0.3, j: 0.08, l: v(G, 'squelch', 4), lg: 0.45, lr: 0.9 },
    'shot-quill': { f: v(G, 'ab_quill', 1), g: 0.75, e: 0.3, j: 0.1, w: 0.1 },
    'shot-spit': { f: v(G, 'ab_spit', 1), g: 0.6, e: 0.3, j: 0.1 },
  });
}
/** a gore sound at a volume already scaled by distance */
export const goreSfx = (name: string, k: number, v: number) => { if (v > 0.02) sfx(name, k, v); };
