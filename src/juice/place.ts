// PLACEMENT JUICE (V9.md 4 "Placement"): anything set down drops the last 0.3 m, lands squashed to 0.85 tall and 1.12
// wide, springs past its size to 1.05 and settles at 1.0, all in 0.25 s; at touch-down a ring of dust rolls out sized
// by its weight (soft puffs in the ground's own colour, juice/dust.ts), a recorded thunk plays (+-5% pitch, lower for heavier things, steel feet clank) and a scuff stays on
// the ground. Machines of 2 t or more also shake the view (src/juice/shake.ts); nothing lighter does.
// The curve, by ms since it was let go:
//     0  hangs 0.30 m up, stretched (1.08 tall, 0.96 wide)       80  landed, squashed 0.85 / 1.12 (the dust, the thunk)
//   160  overshoot 1.05 / 0.97                                  250  settled 1.0 / 1.0
// API:
//   placeCurve(ms) -> { y, sy, sxz, landed }       the curve itself (y in metres above the rest height)
//   massOf(kind) -> tonnes                         a machine's weight (its frame and casing by volume and kind)
//   dropIn(g, target, o?)                          drop a placed FBuilding (its jz hook), a construction Site (its
//                                                  mesh) or any Object3D (o.obj); returns a Promise when settled
//   landFx(g, x, y, z, o)                          the touch-down alone: dust ring, thunk, scuff mark, heavy shake
// The juice clock (ui/kit/juice.ts juiceNow) drives it, so QA can freeze it on exact frames.
import type * as THREE from 'three';
import type { Game } from '../game/game';
import type { FBuilding } from '../factory/factory';
import type { Site } from '../logistics/sites';
import { FDEFS, type FKind } from '../factory/defs';
import { onFrame, juiceNow, placeDust } from '../ui/kit/juice';
import { sfx } from '../audio/audio';
import { groundMark } from '../game/details';
import { shakeMachine } from './shake';
import { groundDust, dustRamp } from './dust';
import './sounds';

export const DROP_M = 0.3, LAND_MS = 70, SETTLE_MS = 250;
// [ms, height scale, width scale]; smooth steps between keys (every key is a turning point of the spring)
const KEYS: [number, number, number][] = [[0, 1.08, 0.96], [LAND_MS, 1.0, 1.0], [80, 0.85, 1.12], [160, 1.05, 0.97], [210, 0.99, 1.005], [SETTLE_MS, 1, 1]];
const smooth = (u: number) => u * u * (3 - 2 * u);
/** the placement curve at ms since release: lift above rest (m), height and width scale, and whether it has landed */
export function placeCurve(ms: number): { y: number; sy: number; sxz: number; landed: boolean } {
  if (ms <= 0) return { y: DROP_M, sy: KEYS[0][1], sxz: KEYS[0][2], landed: false };
  if (ms >= SETTLE_MS) return { y: 0, sy: 1, sxz: 1, landed: true };
  const y = ms < LAND_MS ? DROP_M * (1 - (ms / LAND_MS) ** 2) : 0;
  let i = 0; while (i < KEYS.length - 2 && ms > KEYS[i + 1][0]) i++;
  const [t0, a0, b0] = KEYS[i], [t1, a1, b1] = KEYS[i + 1], u = smooth(Math.min(1, (ms - t0) / (t1 - t0)));
  return { y, sy: a0 + (a1 - a0) * u, sxz: b0 + (b1 - b0) * u, landed: ms >= LAND_MS };
}

/** hand-built things weigh what they are made of; everything else by its volume and what kind of machine it is */
const MASS: Partial<Record<string, number>> = {
  field_bench: 0.2, sawbench: 0.35, campfire_forge: 0.9, burner_drill: 2.4, kiln: 3.5, shed: 1.2, pole: 0.25, crate: 0.15, wall: 1.5,
  turret: 2.2, silo: 3, found: 0.8, implant_table: 0.45, cage_trap: 0.12, trough: 0.08, straw_bed: 0.05, nest: 0.05,
};
const DENSE = new Set(['production', 'extract', 'power', 'special', 'defence']);
/** a machine's weight in tonnes */
export function massOf(kind: FKind | string): number {
  const m = MASS[kind]; if (m !== undefined) return m;
  const d = (FDEFS as Record<string, { w: number; d: number; h: number; cat: string } | undefined>)[kind];
  if (!d) return 0.3;
  return d.w * d.d * Math.max(0.3, d.h) * (DENSE.has(d.cat) ? 0.2 : 0.05);
}
/** weight on the dust's 0..1 scale (a bench ~0.15, a 2 t drill ~0.55, a 10 t manufacturer ~1) */
export const dustW = (t: number) => Math.max(0.08, Math.min(1, Math.log10(1 + t * 3) / 1.5));

export interface LandOpts { massT: number; fw?: number; fd?: number; metal?: boolean; ground?: 'dirt' | 'snow' | 'stone' | 'sand' | 'metal'; quiet?: boolean; mark?: boolean }
/** the touch-down: the dust ring (scaled by weight, spread to the footprint), the thunk, a scuff that stays, the shake */
export function landFx(g: Game, x: number, y: number, z: number, o: LandOpts) {
  const w = dustW(o.massT), fw = o.fw ?? 1, fd = o.fd ?? 1, col = groundDust(g, x, z);
  // the dust rolls out from under the footprint's edge as seen from here (its four corners on screen)
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, ok = true;
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [sx, sy, on] = g.screenOf(x + (dx * fw) / 2, y + 0.05, z + (dz * fd) / 2); ok &&= on;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  if (ok) {
    const rx = Math.max(6, (x1 - x0) / 2), ry = Math.max(3, (y1 - y0) / 2);
    placeDust((x0 + x1) / 2, (y0 + y1) / 2, w, { ground: o.ground === 'metal' ? 'metal' : dustRamp(col), sound: false, scale: Math.max(0.7, Math.min(1.8, 0.6 + rx / 120)), foot: [rx * 0.92, ry * 0.92] });
  }
  // and soft puffs in the world, round the whole footprint (the far side's show over the top of a low machine)
  g.fx.dust(x, y + 0.08, z, Math.round(8 + w * 12), col, { rx: fw / 2, rz: fd / 2, speed: 0.9 + w * 1.1, up: 0.35 + w * 0.3, size: 2.4 + w * 1.6, life: 0.8 + w * 0.5 });
  const v = g.audible(x, z);
  if (!o.quiet && v > 0.02) sfx(o.metal ? 'thunk-metal' : 'thunk', Math.max(0.6, Math.min(2, 0.7 + o.massT * 0.12)), Math.min(1, 0.45 + w * 0.6) * v);
  if (o.mark !== false && o.massT >= 0.3) for (let i = 0; i < 2; i++) groundMark('scuff', x + (Math.random() - 0.5) * fw * 0.6, z + (Math.random() - 0.5) * fd * 0.6, Math.max(fw, fd) * (0.75 + Math.random() * 0.2));
  const c = g.cam.target;
  shakeMachine(o.massT, Math.hypot(x - c.x, z - c.z));
}

type Target = { b: FBuilding } | { site: Site } | { obj: THREE.Object3D };
/** the latest drop of each thing (a newer one takes over), and an object's rest pose while it drops */
const gen = new WeakMap<object, number>(), rest = new WeakMap<object, { y: number; s: THREE.Vector3 }>();
/**
 * drop something that was just set down: the curve on its scale and height, landFx at touch-down. A building uses the
 * renderer's juice hook (b.jz = [width, height, lift]) and its GLB part (__lp); a site its mesh; any object its own
 * position and scale. A second drop of the same thing restarts it.
 */
export function dropIn(g: Game, t: Target, o: Partial<LandOpts> & { kind?: string; moved?: boolean; ground?: LandOpts['ground'] } = {}): Promise<void> {
  const b = 'b' in t ? t.b : null, s = 'site' in t ? t.site : null, obj = 'obj' in t ? t.obj : s ? s.mesh : null;
  const key: object = b ?? obj!;
  const kind = o.kind ?? (b ? b.kind : s ? s.kind : '');
  const massT = o.massT ?? massOf(kind), fw = b?.fw ?? s?.fw ?? o.fw ?? 1, fd = b?.fd ?? s?.fd ?? o.fd ?? 1;
  const lp = b ? (b as unknown as { __lp?: THREE.Object3D }).__lp : undefined;
  const r0 = obj ? rest.get(obj) ?? { y: obj.position.y, s: obj.scale.clone() } : null;
  if (obj && r0) rest.set(obj, r0);
  const y0 = b ? b.y : s ? s.y + 0.02 : r0!.y;
  const s0 = r0?.s ?? null;
  const x = b ? b.x : s ? s.cx + s.fw / 2 : obj!.position.x, z = b ? b.z : s ? s.cz + s.fd / 2 : obj!.position.z;
  const my = (gen.get(key) ?? 0) + 1; gen.set(key, my);
  const t0 = juiceNow() + (o.moved ? 30 : 0);
  let landed = false;
  const metal = o.metal ?? /miner|drill|smelter|foundry|refinery|manufacturer|assembler|constructor|boiler|steamgen|reactor|fab|turret|silo|pump/.test(kind);
  return new Promise((res) => {
    const end = () => {
      if (b) { (b as unknown as { jz?: unknown }).jz = undefined; if (lp) { lp.position.y = y0; lp.scale.set(1, 1, 1); } }
      if (obj && s0) { obj.position.y = y0; obj.scale.copy(s0); rest.delete(obj); }
      res();
    };
    onFrame(() => {
      if (gen.get(key) !== my) { res(); return false; }
      if (b?.dead) { end(); return false; }
      const ms = juiceNow() - t0, c = placeCurve(ms);
      // a moved one drops from half the height (it was only lifted)
      const lift = c.y * (o.moved ? 0.5 : 1);
      if (b) { (b as unknown as { jz?: [number, number, number] }).jz = [c.sxz, c.sy, lift]; if (lp) { lp.position.y = y0 + lift; lp.scale.set(c.sxz, c.sy, c.sxz); } }
      if (obj && s0) { obj.position.y = y0 + lift; obj.scale.set(s0.x * c.sxz, s0.y * c.sy, s0.z * c.sxz); }
      if (c.landed && !landed) { landed = true; landFx(g, x, y0, z, { massT, fw, fd, metal, ground: o.ground, quiet: o.quiet, mark: o.mark ?? !o.moved }); }
      if (ms >= SETTLE_MS) { end(); return false; }
      return true;
    });
  });
}
