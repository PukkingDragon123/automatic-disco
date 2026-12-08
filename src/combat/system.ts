// COMBAT + GORE in the game (the V9 system: game.ts installs every src/<dir>/system.ts). One physical fight model for
// every blow in the colony view: the wild's and the rivals' (game/ai.ts strike), the beast squads' (src/troops, the
// same strike under their orders), the rogue episodes' (beasts/rogue.ts through BEAST_HIT.impulse and the gore API),
// the fauna abilities' squirts and self-detonations (life/abilities setGore) and combat.attack below.
//   game.combat (window.__combat): { combat, gore, corpses, ragdolls, attack(a, t, kind?), stats() }
//   game.gore                      the gore layer (story.ts and the old pod gore route their splats to it)
// The old 2D gore (game/gore.ts on the player: hand-drawn blood sprites, flat discs) and the details layer's
// hand-drawn hit stars and blood puffs stand down: their calls come here.
// Juice (src/juice): impacts and landings kick dust in the ground's colour and heavy ones shake the view; a blast's
// scorch is the details layer's groundMark; blood keeps its own decal path (gore/decals.ts).
// Frame order: world.update (AI, the bodies' sync) -> combat.update (knockbacks slide, the stagger leans, the shots
// fly) -> gore.update -> corpses -> [physics advance] -> ragdolls.update (the dead bodies' bones follow the physics)
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import { Gore } from '../gore/gore';
import { Corpses } from '../gore/corpses';
import { registerGoreSounds } from '../gore/sounds';
import { setGore, type GoreApi } from '../life/abilities/host';
import { whenPhysics } from '../physics/system';
import { BEAST_HIT } from '../beasts/rogue';
import { Combat, type AttackKind } from './combat';
import { Ragdolls } from './ragdoll';
import { groundMark } from '../game/details';
import { kickDust } from '../juice/dust';
import { shakeExplosion, shakeStomp } from '../juice/shake';

export interface CombatApi {
  combat: Combat; gore: Gore; corpses: Corpses; ragdolls: Ragdolls | null;
  /** one blow now (see combat.ts): the damage dealt */
  attack(a: Creature, t: Creature, kind?: AttackKind): number;
  /** the frame cost (ms, smoothed) and the live counts */
  stats(): { combatMs: number; goreMs: number; ragMs: number; ragdolls: number; ragBodies: number; drops: number; decals: number; pieces: number; corpses: number; knocks: number; blows: number; deaths: number };
}
/** corpses kept for butchery at most (the oldest beyond it rot as the world's own) */
const CORPSE_CAP = 60;
/** the lightest body kept as a corpse (kg): a vole is eaten where it lies */
const CORPSE_MIN_KG = 6;

export function install(g: Game) {
  registerGoreSounds();
  const W = g.world;
  const gore = new Gore(g), corpses = new Corpses(g, gore), combat = new Combat(g, gore);
  let ragdolls: Ragdolls | null = null, gone = false, errs = 0, ragMs = 0;
  const err = (w: string, e: unknown) => { if (errs++ < 6) console.error(w, e); };
  setGore(g, gore);
  (g as unknown as { gore: Gore }).gore = gore;
  // the pod's old gore: its entry points come here (its death call is ours below, its own wound is a no-op)
  const pg = (g as unknown as { player?: { gore?: Record<string, unknown> } }).player?.gore;
  if (pg) {
    const api = gore as unknown as GoreApi;
    pg.die = () => undefined; pg.wound = () => undefined;
    pg.hit = api.hit.bind(gore); pg.splat = api.splat.bind(gore); pg.gib = api.gib.bind(gore); pg.sever = api.sever.bind(gore);
  }
  // the world's hooks: every hit and every death
  const d0 = W.hooks.onDamage;
  W.hooks.onDamage = (c, amt, by) => {
    // the details layer's hand-drawn hit star and blood puff stand down (it skips a body it cannot see)
    const vis = c.mesh.visible; c.mesh.visible = false;
    try { d0?.(c, amt, by); } finally { c.mesh.visible = vis; }
    try { combat.onDamage(c, amt, by); } catch (e) { err('combat damage', e); }
  };
  const k0 = W.hooks.onDeath;
  const fx = g.fx as unknown as { burst: (...a: unknown[]) => unknown };
  W.hooks.onDeath = (c, by) => {
    // the base death's bright particle puff stands down: the body bleeds out for real below
    const b0 = fx.burst; fx.burst = () => undefined;
    try { k0?.(c, by); } finally { fx.burst = b0; }
    try { combat.onDeath(c, by); } catch (e) { err('combat death', e); }
    try { if (c.mass >= CORPSE_MIN_KG && !c.fx.dissolve.value) { corpses.add(c); if (corpses.list.length > CORPSE_CAP) corpses.list.shift(); } } catch (e) { err('corpse', e); }
  };
  // a rogue's blow pushes through the knockback (beasts/rogue.ts)
  BEAST_HIT.impulse = (c, imp, at) => combat.knock(c, imp, at);
  // the claw butchers corpses and severed limbs (colony/salvage.ts ext; a new colony after a retry has a new salvage)
  const hooked = new WeakSet<object>();
  let physAsked = false;
  g.update$.push((dt: number) => {
    if (gone) return;
    // the physics system installs after this one (alphabetical): its promise is asked for on the first tick
    if (!physAsked) { physAsked = true; hookPhysics(); }
    const s = g.colony?.salvage;
    if (s && !hooked.has(s)) { hooked.add(s); s.ext.push((x, z) => corpses.provider(x, z)); }
    try { combat.update(dt); } catch (e) { err('combat', e); }
    try { gore.update(dt); } catch (e) { err('gore', e); }
    try { corpses.update(); } catch (e) { err('corpses', e); }
  });
  // physics: the pieces and the ragdolls are bodies; the ragdolls' poses follow each physics step
  const hookPhysics = () => whenPhysics(g).then((P) => {
    if (gone) return;
    gore.setPhysics(P.world);
    combat.P = P.world;
    ragdolls = combat.rag = new Ragdolls(g, P.world);
    ragdolls.onLand = (c, y, speed) => combat.landed(c, y, speed);
    // blasts: the living are thrown; a real charge (power 12+) scorches the ground and shakes the view, a beast
    // bursting a wall only kicks the dust (juice: groundMark, shake, dust in the ground's colour)
    P.world.onExplode((at, r, power) => {
      if (gone) return;
      try {
        combat.blast(at, r, power);
        const d = Math.hypot(at.x - g.cam.target.x, at.z - g.cam.target.z), gy = W.surfaceY(at.x, at.z);
        kickDust(g, at.x, gy + 0.15, at.z, Math.round(6 + r * 3), { rx: r * 0.45, rz: r * 0.45, speed: 1.5 + Math.min(4, power * 0.12), up: 1.2, size: 1.6 + r * 0.3 });
        if (power >= 12) { groundMark('scorch', at.x, at.z, Math.max(0.8, r * 0.7)); shakeExplosion(Math.min(1, power / 40), d); }
        else shakeStomp(Math.min(1, power / 8), d);
      } catch (e) { err('blast', e); }
    });
    g.update$.push((dt: number) => {
      if (gone || !ragdolls) return;
      const t0 = performance.now();
      try { ragdolls.update(dt); } catch (e) { err('ragdoll', e); }
      ragMs = ragMs * 0.9 + (performance.now() - t0) * 0.1;
    });
  }).catch((e) => { console.warn('combat: no physics (knockbacks and gore without ragdolls or flying pieces)', e); });

  const api: CombatApi = {
    combat, gore, corpses,
    get ragdolls() { return ragdolls; },
    attack: (a, t, kind) => combat.attack(a, t, kind),
    stats: () => ({
      combatMs: combat.stats.ms, goreMs: gore.stats.ms, ragMs, ragdolls: ragdolls?.list.filter((r) => !!r.rd).length ?? 0,
      ragBodies: ragdolls?.list.reduce((n, r) => n + (r.rd ? Object.keys(r.rd.parts).length : 0), 0) ?? 0,
      drops: gore.spray.live, decals: gore.decals.count, pieces: gore.pieces.length, corpses: corpses.list.length,
      knocks: combat.knocks.size, blows: combat.stats.blows, deaths: combat.stats.deaths,
    }),
  };
  (g as unknown as { combat: CombatApi }).combat = api;
  (window as unknown as { __combat?: CombatApi }).__combat = api;
  const disp = g.dispose.bind(g);
  g.dispose = () => {
    gone = true;
    if (BEAST_HIT.impulse) BEAST_HIT.impulse = null;
    try { ragdolls?.dispose(); combat.dispose(); gore.dispose(); } catch (e) { console.error('combat dispose', e); }
    disp();
  };
}
