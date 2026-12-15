// PHYSICS in the game: the V9 system (game.ts installs every src/<dir>/system.ts). Rapier loads on install (its wasm
// is inside the bundle); once it is up the game has a PhysicsWorld on the region's terrain, the pooled debris, tree
// felling (src/world/fell.ts) and breakable wall shells (shells.ts), and the claw's sources include felled trees.
// The world steps on the sim clock (game.world.time): every frame in update$, and also whenever the claw asks about
// its sources while the clock has run on without a frame (QA routes that step the colony synchronously), so a tree
// cut there still falls. Paused, nothing moves.
//
//   physicsOf(game)   -> { world, chips, fell, shells, advance } | null (null until Rapier is up)
//   whenPhysics(game) -> Promise of the same
// Teammates: world.addBody / addRagdoll / impulse / explode / raycast / onContact (world.ts header), chips.spray,
// shells.damage / shells.blast. Events: tree-cut, tree-falling, tree-crash, log-bucked, log-picked, tree-limbed,
// tree-cleared, wall-broken, chunk-salvaged.
import type { Game } from '../game/game';
import { loadRapier } from './rapier';
import { PhysicsWorld } from './world';
import { Chips } from './chips';
import { Felling } from '../world/fell';
import { Shells } from './shells';

export interface Physics {
  world: PhysicsWorld; chips: Chips; fell: Felling; shells: Shells;
  /** run the world up to the sim clock now (a QA route that steps the clock itself calls it after each slice) */
  advance(): void;
}
const live = new WeakMap<Game, Physics>();
const waiting = new WeakMap<Game, Promise<Physics>>();
export const physicsOf = (g: Game): Physics | null => live.get(g) ?? null;
export const whenPhysics = (g: Game): Promise<Physics> => waiting.get(g) ?? Promise.reject(new Error('physics not installed'));

export function install(g: Game) {
  let P: Physics | null = null, gone = false, err = 0, lastT = g.world.time;
  const hooked = new WeakSet<object>();
  /** run the world up to the sim clock, in slices the stepper takes whole */
  const advance = () => {
    if (!P) return;
    let d = g.world.time - lastT; lastT = g.world.time;
    if (!(d > 0)) { P.world.update(0); return; }
    d = Math.min(d, 2);
    while (d > 1e-6) { const s = Math.min(d, 1 / 15); P.world.update(s); P.fell.update(s); P.shells.update(s); d -= s; }
  };
  const p = loadRapier().then((R) => {
    if (gone) throw new Error('game gone');
    const world = new PhysicsWorld(R, { N: g.region.N, h: g.region.h }, g.world.scene);
    const N = g.region.N, gy = (x: number, z: number) => g.region.heightAt(Math.max(0, Math.min(N - 0.01, x)), Math.max(0, Math.min(N - 0.01, z)));
    const chips = new Chips(g.world.scene, gy);
    world.chips = chips;
    const fell = new Felling(g, world, chips);
    // a titan's path: the trees it walks through fall (eco.ts), never vanish (past 40 trunks lying about, eco
    // tramples them to withered stands instead, to keep the bodies few)
    g.world.eco.fellTree = (i, dir) => fell.trees.length < 40 && !!fell.fell(i, dir, 1.6);
    const shells = new Shells(g, world, chips);
    // a blast flattens the growth round it too
    world.onExplode((at, r, power) => g.world.flora.impulse(at.x, at.z, r, Math.min(3, power / 4)));
    if (g.opts.resumeColony) fell.restore(); else fell.clearSave();
    lastT = g.world.time;
    P = { world, chips, fell, shells, advance };
    live.set(g, P);
    (window as unknown as { __physics?: Physics }).__physics = P;
    return P;
  });
  p.catch((e) => { if (!gone) console.error('physics: Rapier did not load', e); });
  waiting.set(g, p);
  g.update$.push(() => {
    if (!P) return;
    try {
      // the claw asks the felling about trees, trunks and logs (a new colony after a retry has a new salvage)
      const s = g.colony?.salvage;
      if (s && !hooked.has(s)) {
        hooked.add(s);
        s.ext.push((x, z) => { if (!P) return null; if (g.world.time - lastT > 0.25) advance(); return P.fell.provider(x, z) ?? P.shells.provider(x, z); });
      }
      advance();
    } catch (e) { if (err++ < 5) console.error('physics', e); }
  });
  // freed with the game (the wasm world's memory is not the garbage collector's)
  const d0 = g.dispose.bind(g);
  g.dispose = () => {
    gone = true;
    try { if (P) { P.shells.dispose(); P.fell.dispose(); P.chips.dispose(); P.world.dispose(); } } catch (e) { console.error('physics dispose', e); }
    live.delete(g); P = null;
    d0();
  };
}
