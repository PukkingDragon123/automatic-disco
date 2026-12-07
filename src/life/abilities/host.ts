// What the fauna runtimes (abilities, courtship) need from a game, as small interfaces: the world, the particle pools,
// the physics world (when Rapier is up), the gore layer and the sound level by distance. hostOf(game) adapts the real
// game; a QA stage can hand in its own.
//
// GORE API (for the combat/gore task): the abilities only ever call GoreApi below. setGore(host, api) swaps in an
// upgraded implementation (wounds on the sculpted mesh, severable limbs, ragdolls); `burstSelf` is the hook for a
// self-detonation's body (default: blood, glue, gibs, two limbs off, the husk left as a harvestable carcass).
import type * as THREE from 'three';
import type { Game } from '../../game/game';
import type { World } from '../../game/world';
import type { Creature } from '../../game/creature';
import type { Fx } from '../../game/fx';
import type { PhysicsWorld } from '../../physics/world';
import { physicsOf } from '../../physics/system';

export type GibKind = 'flesh' | 'skin' | 'bone' | 'chitin' | 'rock' | 'metal' | 'limb';
export interface GoreApi {
  /** a decal on the ground (blood, venom, oil, glue, ink): size in metres, colour, splat cell, rotation, stretch */
  splat(x: number, z: number, size: number, col: number, o?: { cell?: number; rot?: number; grow?: number; stretch?: number; life?: number }): unknown;
  /** a wound: spray out along dir, droplets, a bleed that keeps dripping */
  hit(c: Creature, dir: THREE.Vector3, dmg: number, o?: { blunt?: boolean }): void;
  /** keep a wound bleeding for dur seconds at rate */
  wound(c: Creature, dur: number, rate: number): void;
  /** a flying piece of the body */
  gib(x: number, y: number, z: number, kind: GibKind, col: number, size: number, o?: { v?: THREE.Vector3; life?: number; bleed?: number; fluid?: number; carbon?: number }): unknown;
  /** cut a limb, the head or the tail off; false when there is nothing left to cut */
  sever(c: Creature, dir: THREE.Vector3, which?: 'any' | 'head'): boolean;
  /** an upgraded self-detonation body (optional; the abilities draw their own when absent) */
  burstSelf?(c: Creature, dir: THREE.Vector3, power: number): void;
}
export interface FaunaHost {
  world: World;
  fx: Fx;
  physics(): PhysicsWorld | null;
  gore(): GoreApi | null;
  /** 0..1 how loud a sound at (x, z) is where the camera looks */
  audible(x: number, z: number): number;
  /** camera shake (explosions only, V9 art bible) */
  shake?(a: number, t: number): void;
  emit?(ev: string, d?: unknown): void;
  /** fog of war: is (x, z) in the player's sight now (ambient fauna hides outside it, as creatures do) */
  seen?(x: number, z: number): boolean;
}
const swapped = new WeakMap<object, GoreApi>();
/** the combat/gore task: replace the gore the abilities use for this game */
export function setGore(g: Game, api: GoreApi) { swapped.set(g, api); }
export function hostOf(g: Game): FaunaHost {
  return {
    world: g.world, fx: g.fx,
    physics: () => physicsOf(g)?.world ?? null,
    gore: () => swapped.get(g) ?? ((g.player as unknown as { gore?: GoreApi } | undefined)?.gore ?? null),
    audible: (x, z) => g.audible(x, z),
    shake: (a, t) => g.cam.shake(a, t),
    emit: (ev, d) => g.emit(ev, d),
    seen: (x, z) => g.vision.revealAll || g.vision.visibleAt(x, z),
  };
}
