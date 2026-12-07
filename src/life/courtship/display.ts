// The display hooks of a creature's mesh (creature-art's standard, anatomy/real/types.ts HOOKS): the flare morph
// (fleece and crests rise, frills and dewlaps spread: fx.flare 0..1) and the emissive pattern (the painted
// bioluminescent markings: fx.glow; ~0.35 a night glow, 1.5+ a display pulse). Models built before the standard have
// neither; the courtship's bone poses and the flash uniform carry the display on them.
//   setFlare(c, k)       the flare morph, 0..1
//   setGlow(c, k | null) hold the markings' glow at k for a display; null hands it back to the night's own glow
//   hasDisplayHooks(c)   whether this creature's model has them
import type { Creature } from '../../game/creature';
import type { CreatureFx } from '../creatureMesh';

type MorphMesh = { morphTargetDictionary?: Record<string, number>; morphTargetInfluences?: number[] };
const MORPHS = ['flare', 'display', 'crest'];
const isReal = (c: Creature) => !!(c.sp.model as { real?: unknown }).real;

export function setFlare(c: Creature, k: number): boolean {
  const fx = c.fx as CreatureFx;
  if (fx.flare) { fx.flare.value = k; if (isReal(c)) return true; }
  const m = c.mesh as unknown as MorphMesh;
  if (m.morphTargetDictionary && m.morphTargetInfluences) {
    for (const n of MORPHS) { const i = m.morphTargetDictionary[n]; if (i !== undefined) { m.morphTargetInfluences[i] = k; return true; } }
  }
  return false;
}

/** the glow each creature had before a display took it over */
const held = new WeakMap<CreatureFx, { auto: boolean; v: number }>();
export function setGlow(c: Creature, k: number | null): boolean {
  const fx = c.fx as CreatureFx;
  if (!fx.glow) return false;
  if (k === null) {
    const h = held.get(fx);
    if (h) { fx.glowAuto = h.auto; fx.glow.value = h.v; held.delete(fx); }
    return true;
  }
  if (!held.has(fx)) held.set(fx, { auto: fx.glowAuto, v: fx.glow.value });
  fx.glowAuto = false;
  // the markings glow over the night's own level
  fx.glow.value = (held.get(fx)!.auto ? fx.glowBase : 0) + k;
  return isReal(c);
}
/** (kept for callers of the earlier name) the pattern's intensity: the markings' glow */
export const setPattern = (c: Creature, k: number) => setGlow(c, k > 0 ? k : null);

/** whether creature-art's display hooks are on this creature's model */
export function hasDisplayHooks(c: Creature) {
  const m = c.mesh as unknown as MorphMesh;
  const real = isReal(c);
  return { flare: real || (!!m.morphTargetDictionary && MORPHS.some((n) => m.morphTargetDictionary![n] !== undefined)), glow: real };
}
