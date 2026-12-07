// ?test=robot: Unit 07 as the V9 pod AI (no walking body: the crashed pod is the player and acts through its arms and
// drones). The real game (game.ts, story off) lands the pod with an EMPTY hold; the route logs that, and
// window.__robot drives the checks and the screenshots from {eval} steps:
//   __robot.stock()        every item in the stores { total, items }
//   __robot.landing        the stock as the colony came up (must be total 0)
//   __robot.salvageAll()   SALVAGE WRECK (the claw takes the near pieces, the carrier drone the far ones)
//   __robot.run(s)         step the colony s sim seconds synchronously (arms, drones, salvage, fabricator)
//   __robot.until(fn, s)   step until fn() or s seconds
//   __robot.full()         salvage everything and check: the landing stock was 0 and the salvage added exactly 12 iron
//                          plate, 8 copper wire, 1 burner engine and nothing else (logs "ROBOT SALVAGE PASS" or "FAIL")
//   __robot.mine()         order the claw onto the seam/rock/tree in reach (with &mine the pod lands beside a seam)
//   __robot.look(x, z, d, yawDeg)  frame the camera
//   __robot.clean()        screenshot hygiene: drop the float slips left over from synchronous stepping, hide subtitles
// Params: &seed=11 &biome=meadow; &mine lands the pod next to a soft seam (found on a scratch copy of the region) so
// the claw can hand-mine it.
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import type { Colony } from '../colony/colony';
import { ITEMS } from '../factory/items';
import { WRECK_YIELD } from '../models/debris';
import { floatLayer } from '../ui/floatText';

type Stock = { total: number; items: Record<string, number> };
const stockOf = (g: Game): Stock => {
  const items: Record<string, number> = {}; let total = 0;
  for (const id of Object.keys(ITEMS)) { const n = g.factory?.count(id as never) ?? 0; if (n > 0) { items[id] = n; total += n; } }
  return { total, items };
};

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 11), biome = (P.get('biome') ?? 'meadow') as import('../world/region').BiomeKey;
  const { Game } = await import('../game/game');
  const { defaultSkid } = await import('../game/podCore');
  let landing: { x: number; z: number } | undefined;
  if (P.has('mine')) landing = await seamLanding(seed, biome, defaultSkid);
  try { localStorage.removeItem(`oddworld.colony.${seed}`); } catch { /* storage off */ }
  const g = new Game(engine, input, { seed, biome, story: false, landing });
  engine.setScreen(g);
  const c = g.colony as Colony;
  const atLanding = stockOf(g);
  console.log(`ROBOT LANDING STOCK total=${atLanding.total} ${JSON.stringify(atLanding.items)} · arms=${c.arms.map((a) => a.name).join(',')} drones=${c.drones.map((d) => d.name).join(',')} crew=${c.teammates.length} wreck=${c.salvage.wreck?.left().length ?? 0} pieces ${JSON.stringify(c.salvage.wreck?.remaining() ?? {})}`);
  g.cam.edgePan = false;
  // every piece that reaches the hold, summed from the colony's 'salvaged' events since the landing
  const salvaged: Record<string, number> = {};
  g.on('salvaged', (d: { yield: Record<string, number> }) => { for (const [k, n] of Object.entries(d.yield)) salvaged[k] = (salvaged[k] ?? 0) + n; });
  const step = (s: number, dt = 1 / 20) => { for (let t = 0; t < s; t += dt) { c.update(dt, dt); g.world.time += dt; } };
  const R = {
    g, c, landing: atLanding,
    stock: () => stockOf(g),
    salvageAll: () => c.salvageAll(),
    run: (s: number) => { step(s); return stockOf(g); },
    until: (fn: () => boolean, s = 60) => { let t = 0; while (t < s && !fn()) { step(0.25); t += 0.25; } return t; },
    full: () => {
      c.salvageAll();
      const t = R.until(() => !c.salvage.wreck?.left().length && !c.drones.some((d) => d.cargo), 600);
      step(2.5); // the last piece's swing into the hold
      // the whole salvage since the landing (pieces stripped by earlier steps count): what the pieces yielded into the
      // hold, and what the stores gained of those items (hand-mined ore, gravel and wood are other items)
      const after = stockOf(g), want = WRECK_YIELD, left = c.salvage.wreck?.left().length ?? 0;
      const gained: Record<string, number> = {}; for (const k of Object.keys(want)) gained[k] = (after.items[k] ?? 0) - (atLanding.items[k] ?? 0);
      const same = (a: Record<string, number>) => Object.keys(a).filter((k) => a[k]).length === Object.keys(want).length && Object.entries(want).every(([k, n]) => a[k] === n);
      const ok = atLanding.total === 0 && left === 0 && same(salvaged) && same(gained);
      const line = `ROBOT SALVAGE ${ok ? 'PASS' : 'FAIL'} after ${t.toFixed(1)} s: landing stock ${atLanding.total}; the wreck gave iron_plate=${salvaged.iron_plate ?? 0} copper_wire=${salvaged.copper_wire ?? 0} burner_engine=${salvaged.burner_engine ?? 0} ${JSON.stringify(salvaged)}; stores gained ${JSON.stringify(gained)}; pieces left ${left}; stores now ${JSON.stringify(after.items)}`;
      console.log(line);
      return line;
    },
    mine: () => {
      const arm = c.arms.find((a) => a.kind === 'manipulator'); if (!arm) return 'no manipulator';
      // the nearest soft seam point in the arm's reach, else a rock or a tree
      const pod = c.pod; let best: { x: number; z: number; d: number; name: string } | null = null;
      for (let r = 3.2; r <= arm.reach - 0.2; r += 0.4) for (let a = 0; a < 64; a++) {
        const x = pod.x + Math.sin((a / 64) * Math.PI * 2) * r, z = pod.z + Math.cos((a / 64) * Math.PI * 2) * r;
        if (!arm.inReach(x, z)) continue;
        const s = c.salvage.sourceAt(x, z); if (typeof s === 'string' || s.k === 'piece') continue;
        const pri = s.k === 'seam' ? 0 : s.k === 'rock' ? 100 : 200;
        if (!best || pri + r < best.d) best = { x, z, d: pri + r, name: s.name };
      }
      if (!best) return 'nothing to mine in reach';
      const why = c.salvage.mineAt(arm, best.x, best.z);
      console.log(`ROBOT MINE ${best.name} at ${best.x.toFixed(1)},${best.z.toFixed(1)} ${why || 'ordered'}`);
      return why || best.name;
    },
    clean: () => {
      (floatLayer(g) as unknown as { pops: unknown[] }).pops.length = 0;
      if (!document.getElementById('robot-qa-css')) { const st = document.createElement('style'); st.id = 'robot-qa-css'; st.textContent = '.sub7{display:none!important}'; document.head.append(st); }
      return true;
    },
    look: (x: number, z: number, d = 14, yawDeg?: number) => { g.cam.lookAt(x, z, true); g.cam.dist = g.cam.distGoal = d; if (yawDeg !== undefined) g.cam.yaw = g.cam.yawGoal = (yawDeg * Math.PI) / 180; return [x, z]; },
  };
  (window as unknown as { __robot: typeof R }).__robot = R;
  // frame the pod and the wreck strewn behind it
  const w = c.salvage.wreck;
  if (w) { const k = w.skid; R.look(k.x - k.dirX * 5, k.z - k.dirZ * 5, 22, (Math.atan2(k.dirZ, -k.dirX) * 180) / Math.PI); }
}

/** a landing beside a soft (tier 0, visible) seam whose edge lies in the first hardpoint's sector, found on a scratch
 *  copy of the region (same seed, so the game's own copy agrees) */
async function seamLanding(seed: number, biome: import('../world/region').BiomeKey, defaultSkid: (x: number, z: number) => { x: number; z: number }) {
  const { Region, BIOMES } = await import('../world/region');
  const { planetPalette } = await import('../world/palette');
  const { ORES } = await import('../world/geo/ores');
  const { HP_ANG } = await import('../colony/podModel');
  const R = new Region(seed, BIOMES[biome], planetPalette(seed, undefined)), L = R.landing, N = R.N;
  const soft = R.deposits.filter((d) => d.amount > 0 && !d.hidden && (d.tier ?? (d.ore ? ORES[d.ore]?.tier : 0) ?? 0) === 0 && !!(d.item && ITEMS[d.item]))
    .sort((a, b) => (a.ore ? 0 : 1000) - (b.ore ? 0 : 1000) + Math.hypot(a.x - L.x, a.z - L.z) - Math.hypot(b.x - L.x, b.z - L.z)); // ore seams first
  for (const d of soft.slice(0, 12)) {
    for (let rr = d.r + 3.5; rr <= d.r + 6; rr += 1) for (let a = 0; a < 24; a++) {
      const cx = d.x + Math.cos((a / 24) * Math.PI * 2) * rr, cz = d.z + Math.sin((a / 24) * Math.PI * 2) * rr;
      if (cx < 8 || cz < 8 || cx > N - 8 || cz > N - 8) continue;
      const f = R.freeNear(Math.min(N - 6, Math.max(6, cx)), Math.min(N - 6, Math.max(6, cz)), 12); if (!f) continue;
      const sk = defaultSkid(f[0], f[1]), hp = Math.atan2(-sk.x, -sk.z);
      // the seam's nearest edge point from the pod
      const dx = d.x - f[0], dz = d.z - f[1], dd = Math.hypot(dx, dz), ex = f[0] + (dx / dd) * (dd - d.r * 0.6), ez = f[1] + (dz / dd) * (dd - d.r * 0.6);
      const de = Math.hypot(ex - f[0], ez - f[1]), da = Math.atan2(Math.sin(Math.atan2(ex - f[0], ez - f[1]) - hp), Math.cos(Math.atan2(ex - f[0], ez - f[1]) - hp));
      if (de > 3.4 && de < 6.4 && Math.abs(da) < 1.3) { console.log(`ROBOT SEAM LANDING beside ${d.item} seam at ${d.x.toFixed(0)},${d.z.toFixed(0)} (r ${d.r.toFixed(1)}): pod ${f[0].toFixed(1)},${f[1].toFixed(1)} · hardpoint 01 ${(HP_ANG[0] * 180 / Math.PI).toFixed(0)} deg`); return { x: f[0], z: f[1] }; }
    }
  }
  console.warn('ROBOT SEAM LANDING: no soft seam fits; landing at the default spot');
  return undefined;
}
