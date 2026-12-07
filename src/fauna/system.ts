// FAUNA in the game (the V9 system game.ts installs from src/<dir>/system.ts): the weird abilities and the courtship
// displays of the wild and of the colony's beasts, the birds (flocks per biome) and the invertebrates
// (src/life/{abilities,courtship,avian,invert}). It hooks the wild AI (game/ai.ts FAUNA: an ability after a think, a display in 'mate'), registers the
// Breeding Pen's courtship gate (life/courtship/pen.ts) and steps everything on the sim clock after the world's
// animation (the displays' poses go on top of the animator's, before the frame is drawn).
//
//   faunaOf(game) -> { abilities, courtship, avian, invert, host } | null
import type { Game } from '../game/game';
import { FAUNA } from '../game/ai';
import { Abilities } from '../life/abilities/runtime';
import { Courtship } from '../life/courtship/runtime';
import { registerCourtship } from '../life/courtship/pen';
import { hostOf, type FaunaHost } from '../life/abilities/host';
import { registerFaunaSounds } from '../life/abilities/sounds';
import { Avian } from '../life/avian/flocks';
import { Invert } from '../life/invert/bugs';

export interface Fauna { abilities: Abilities; courtship: Courtship; avian: Avian; invert: Invert; host: FaunaHost; extra: ((dt: number) => void)[] }
const live = new WeakMap<Game, Fauna>();
export const faunaOf = (g: Game): Fauna | null => live.get(g) ?? null;

export function install(g: Game) {
  registerFaunaSounds();
  const host = hostOf(g);
  const F: Fauna = { abilities: new Abilities(host), courtship: new Courtship(host), avian: new Avian(host), invert: new Invert(host), host, extra: [] };
  // the region's birds (V9 pacing: harmless, they only flee)
  F.avian.populate(g.region.biome.key);
  // the region's invertebrates: swarms, and giants kept away from the landing (V9 pacing: none of them hurts anyone)
  F.invert.populate(g.region.biome.key, g.region.landing);
  live.set(g, F);
  registerCourtship(g.world, F.courtship);
  FAUNA.think = (c, w) => (w === g.world ? F.abilities.think(c) : false);
  FAUNA.court = (c, m, w, dt) => (w === g.world ? F.courtship.step(c, m, dt) : false);
  FAUNA.courting = (c) => F.courtship.courting(c);
  let err = 0;
  g.update$.push((dt) => {
    // (paused frames too: the animator re-posed the bones, the display's poses go back on)
    try { F.abilities.update(dt); F.courtship.update(dt); F.avian.update(dt); F.invert.update(dt); for (const f of F.extra) f(dt); } catch (e) { if (err++ < 5) console.error('fauna', e); }
  });
  (window as unknown as { __fauna?: Fauna }).__fauna = F;
  const d0 = g.dispose.bind(g);
  g.dispose = () => {
    try { F.abilities.dispose(); F.avian.dispose(); F.invert.dispose(); } catch (e) { console.error('fauna dispose', e); }
    if (live.get(g) === F) { FAUNA.think = FAUNA.court = undefined; FAUNA.courting = undefined; }
    live.delete(g);
    d0();
  };
}
