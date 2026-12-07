// The recorded sounds of the weird abilities, the courtship calls and the wings of birds and insects (fauna). All are
// CC0 Freesound recordings, cut, peak-matched and encoded mono 40 kbps by an offline script; credited in CREDITS.md
// ("Fauna: abilities, courtship, wings"). Nothing here is synthesised: the audio module only plays the files.
import { defineSfx, sfx, type SfxDef } from '../../audio/audio';

const G = 'sfx/game/';
const v = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${G}${name}_${i + 1}`);

const DEFS: Record<string, SfxDef> = {
  // abilities
  'ab-squirt': { f: v('ab_squirt', 3), g: 0.75, e: 0.4, j: 0.1, w: 0.08 },
  'ab-burst': { f: v('ab_burst', 2), g: 1, e: 0.3, j: 0.08, w: 0.3, l: v('ab_squirt', 3), lg: 0.6, lr: 0.8 },
  'ab-pop': { f: v('ab_pop', 1), g: 0.7, e: 0.2, j: 0.12, w: 0.25 },
  'ab-hiss': { f: v('ab_hiss', 2), g: 0.7, e: 0.2, j: 0.1, w: 0.1 },
  'ab-puff': { f: v('ab_puff', 2), g: 0.75, e: 0.3, j: 0.1, w: 0.15 },
  'ab-bubble': { f: v('ab_bubble', 1), g: 0.5, e: 0.2, j: 0.12 },
  'ab-quill': { f: v('ab_quill', 1), g: 0.8, e: 0.3, j: 0.08, w: 0.1 },
  'ab-whoosh': { f: v('ab_whoosh', 3), g: 0.55, j: 0.1 },
  'ab-snap': { f: v('ab_snap', 2), g: 1, e: 0.2, j: 0.06, w: 0.35 },
  'ab-snakehiss': { f: v('ab_snakehiss', 2), g: 0.7, e: 0.3, j: 0.08 },
  'ab-spit': { f: v('ab_spit', 1), g: 0.6, e: 0.3, j: 0.1 },
  'ab-cough': { f: v('ab_cough', 3), g: 0.7, e: 0.5, j: 0.1, w: 0.1 },
  'ab-thud': { f: v('ab_thud', 3), g: 1, e: 0.4, j: 0.08, w: 0.3 },
  'ab-vomit': { f: v('ab_vomit', 1), g: 0.75, e: 0.4, j: 0.1 },
  'ab-twig': { f: v('ab_twig', 2), g: 0.7, e: 0.2, j: 0.1 },
  // courtship calls and songs
  'court-song': { f: v('court_song', 3), g: 0.55, e: 0.25, j: 0.05, w: 0.25 },
  'court-coo': { f: v('court_coo', 2), g: 0.6, e: 0.35, j: 0.06, w: 0.15 },
  'court-caw': { f: v('court_caw', 1), g: 0.55, e: 0.35, j: 0.08, w: 0.2 },
  'court-hoot': { f: v('court_hoot', 2), g: 0.6, e: 0.35, j: 0.05, w: 0.3 },
  'court-peacock': { f: v('court_peacock', 2), g: 0.55, e: 0.3, j: 0.06, w: 0.3 },
  'court-gobble': { f: v('court_gobble', 1), g: 0.55, e: 0.4, j: 0.08, w: 0.15 },
  'court-croak': { f: v('court_croak', 1), g: 0.6, e: 0.5, j: 0.08, w: 0.15 },
  'court-chirp': { f: v('court_chirp', 2), g: 0.45, e: 0.3, j: 0.06 },
  'court-bellow': { f: v('court_bellow', 2), g: 0.75, e: 0.45, j: 0.05, w: 0.4 },
  'court-rattle': { f: v('court_rattle', 1), g: 0.65, e: 0.3, j: 0.08 },
  // wings and insects
  'wing-flap': { f: v('wing_flap', 2), g: 0.45, e: 0.4, j: 0.12 },
  'bug-buzz': { f: v('bug_buzz', 2), g: 0.35, e: 0.4, j: 0.1 },
  'bug-wing': { f: v('bug_wing', 2), g: 0.4, e: 0.3, j: 0.1 },
};
let done = false;
/** register the fauna sounds once (the system calls it at install; the QA route too) */
export function registerFaunaSounds() { if (done) return; done = true; defineSfx(DEFS); }
export const FAUNA_SOUND_IDS = Object.keys(DEFS);
/** play a fauna sound at a size (bigger = lower) and a volume (the game's audible(x, z) by distance) */
export function play(id: string, k = 1, vol = 1) { registerFaunaSounds(); sfx(id, k, vol); }
