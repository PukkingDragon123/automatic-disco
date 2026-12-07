// The shared human builder's data (src/limbo/human): what model.ts reads to build a person on LIMBOPHOBIA's
// researcher rig, and the registry that lets id-based callers (portraits, name tapes) find them. Pure data.
// Each game registers its own people: ODDWORLD registers Teo Barrera (src/social/guide.ts), MERIDIAN its crew
// roster (src/space/crew/roster.ts). Nothing here knows either game.
import type { Appearance, Outfit } from '../entities/humanRig';
import type { SpecOverrides } from '../entities/gg/spec';

/** gear pieces built in 3D on the bones (model.ts) */
export type Gear =
  | 'patchL' | 'patchR' | 'nameTape' | 'lanyard' | 'tablet' | 'stylus' | 'earpiece' | 'rankBoards' | 'capBadge' | 'chrono' | 'mug'
  | 'toolBelt' | 'goggles' | 'kneePads' | 'earDefenders' | 'wrench' | 'flightPatches' | 'aviators' | 'headsetNeck'
  | 'stethoscope' | 'medScanner' | 'penlights' | 'wristComp' | 'fieldVest' | 'seedPouch' | 'specimenJar' | 'sprig'
  | 'apron' | 'towel' | 'readers' | 'ladle' | 'tacVest' | 'holster' | 'shoulderRadio' | 'braidTie' | 'pencilEar' | 'clipboard';

/** a person the builder can make: body (app), clothes (outfit), proportions (ov), gear and a badge colour */
export interface HumanDef {
  id: string; name: string; short: string; callsign?: string;
  app: Appearance; outfit: Outfit; ov: SpecOverrides; gear: Gear[];
  /** extra root scale on top of app.height (which the rig clamps to 0.9..1.1) */
  scale: number;
  /** badge colour band (department) */
  dept_col: [number, number, number];
}

const PEOPLE = new Map<string, HumanDef>();
const subs = new Set<(d: HumanDef) => void>();
/** add (or replace) a person; their name tape is painted on the shared page (paint.ts) */
export function registerHuman(d: HumanDef) { PEOPLE.set(d.id, d); for (const f of subs) f(d); }
export function humanDef(id: string): HumanDef | null { return PEOPLE.get(id) ?? null; }
export function humanIds(): string[] { return [...PEOPLE.keys()]; }
/** paint.ts listens so a person registered after the page was painted still gets a name tape */
export function onHuman(f: (d: HumanDef) => void) { subs.add(f); for (const d of PEOPLE.values()) f(d); return () => subs.delete(f); }
