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
//   __robot.cutWood(n)     the claw cuts the tree in reach until the stores hold n Log Wood (returns the seconds)
//   __robot.crate()        a Wooden Crate in the arms' reach, paid with the wood the claw cut (8 carbon-class items:
//                          the BUILD menu is PATH-gated in R2, so the route places it with the real cost taken here)
//   __robot.droneMine()    the nearest soft ore seam past the arms' reach: the carrier drone works it with its grab
//   __robot.crateHas()     what the crate in reach holds
//   __robot.flat()         the carrier's battery runs flat out there: it limps home at 0.5 m/s with its load
// Params: &seed=11 &biome=meadow; &mine lands the pod next to a soft seam (found on a scratch copy of the region) so
// the claw can hand-mine it.
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import type { Colony } from '../colony/colony';
import { ITEMS } from '../factory/items';
import { WRECK_YIELD } from '../models/debris';
import { floatLayer } from '../ui/floatText';
import { KIND_INFO } from '../inv/kinds';
import type { Storage } from '../inv/storage';

type Stock = { total: number; items: Record<string, number> };
/** every real item in the stores: the hold, the containers and the works' central stock (counted per item, so a
 *  material class such as carbon is not counted again on top of the wood that pays it) */
const stockOf = (g: Game): Stock => {
  const items: Record<string, number> = {}; let total = 0;
  const add = (id: string, n: number) => { if (n > 0 && ITEMS[id]) { items[id] = (items[id] ?? 0) + n; total += n; } };
  const st = (g as unknown as { storage?: Storage }).storage;
  if (st) {
    for (const ct of st.all()) for (const e of ct.contents()) add(e.item, e.n);
    for (const [id, n] of Object.entries((g.factory as unknown as { inventory?: Record<string, number> } | undefined)?.inventory ?? {})) add(id, Math.floor(n));
  } else for (const id of Object.keys(ITEMS)) add(id, g.factory?.count(id as never) ?? 0);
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
  // the colony stepped synchronously; the fog of war follows the units every quarter second as it does in play
  const step = (s: number, dt = 1 / 20) => { let v = 0; for (let t = 0; t < s; t += dt) { c.update(dt, dt); g.world.time += dt; if ((v += dt) >= 0.25) { v = 0; g.vision.update(0.25, true); } } g.vision.update(0, true); };
  const R = {
    g, c, landing: atLanding,
    /** the tree spot the claw last cut wood at */
    lastTree: null as { x: number; z: number } | null,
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
    cutWood: (n = 8) => {
      const arm = c.arms.find((a) => a.kind === 'manipulator'); if (!arm) return -1;
      // tree spots in the claw's sector, the comfortable middle of the boom's reach first
      const pod = c.pod, spots: { x: number; z: number; r: number }[] = [];
      for (let r = 3.2; r <= arm.reach - 0.2; r += 0.4) for (let a = 0; a < 64; a++) {
        const x = pod.x + Math.sin((a / 64) * Math.PI * 2) * r, z = pod.z + Math.cos((a / 64) * Math.PI * 2) * r;
        if (!arm.inReach(x, z)) continue;
        const s = c.salvage.sourceAt(x, z); if (typeof s !== 'string' && s.k === 'tree') spots.push({ x, z, r });
      }
      spots.sort((p, q) => Math.abs(p.r - 5.2) - Math.abs(q.r - 5.2));
      const wood = () => c.stock.count('wood');
      let t = 0; const tried: string[] = [];
      for (const sp of spots) {
        if (wood() >= n || t > 150) break;
        const w0 = wood(), why = c.salvage.mineAt(arm, sp.x, sp.z);
        if (why) { tried.push(`r${sp.r.toFixed(1)}: ${why}`); continue; }
        let tt = 0; while (arm.job && wood() < n && tt < 40) { step(0.5); tt += 0.5; }
        step(1); t += tt + 1;
        tried.push(`r${sp.r.toFixed(1)}: +${wood() - w0} wood in ${tt.toFixed(1)} s`);
        if (wood() > w0) R.lastTree = { x: sp.x, z: sp.z };
        if (arm.job) c.salvage.cancel(arm);
      }
      console.log(`ROBOT CUT WOOD ${wood()} log wood in ${t.toFixed(1)} s · ${tried.slice(0, 6).join(' | ')}`);
      return t;
    },
    /** where the claw can actually get down to the ground along its hardpoint's heading: r -> tip miss (m) */
    reachProbe: () => {
      const arm = c.arms.find((a) => a.kind === 'manipulator'); if (!arm) return null;
      const pod = c.pod, h = arm.hpt.angle + pod.yaw, out: Record<string, string> = {};
      for (const r of [3.0, 3.4, 3.8, 4.2, 4.8, 5.5, 6.2, 6.9]) {
        const x = pod.x + Math.sin(h) * r, z = pod.z + Math.cos(h) * r, gy = g.world.surfaceY(x, z);
        arm.target = new THREE.Vector3(x, gy + 0.25, z);
        step(3);
        const tp = arm.tip(new THREE.Vector3());
        out[r.toFixed(1)] = `miss ${Math.hypot(tp.x - x, tp.z - z).toFixed(2)} up ${(tp.y - g.world.surfaceY(tp.x, tp.z)).toFixed(2)}`;
      }
      arm.target = null; step(2);
      return out;
    },
    crate: () => {
      const cost = KIND_INFO.crate.cost as Record<string, number>;
      if (c.stock.lack(cost)) return 'crate: ' + c.stock.lack(cost);
      const pod = c.pod, w = c.salvage.wreck, f = g.factory;
      // the free spot in the arms' reach nearest the hatch, clear of the wreck pieces
      const door = pod.door, spots: [number, number][] = [];
      for (let r = 6.5; r <= 10; r += 0.5) for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2, x = pod.x + Math.sin(a) * r, z = pod.z + Math.cos(a) * r;
        if (w && w.pieces.some((p) => !p.taken && Math.hypot(p.x - x, p.z - z) < 2.2)) continue;
        const cx = Math.floor(x - 1), cz = Math.floor(z - 0.5);
        if (!f.why('crate', cx, cz, 0, true)) spots.push([cx, cz]);
      }
      spots.sort((p, q) => Math.hypot(p[0] + 1 - door.x, p[1] + 0.5 - door.z) - Math.hypot(q[0] + 1 - door.x, q[1] + 0.5 - door.z));
      for (const [cx, cz] of spots.slice(0, 1)) {
        if (!c.stock.pay(cost)) return 'crate: could not pay';
        const b = f.place('crate', cx, cz, 0, true);
        if (!b) return 'crate: place failed';
        const ct = (g as unknown as { storage?: Storage }).storage?.containerOf(b);
        console.log(`ROBOT CRATE ${ct?.label ?? '?'} at ${b.x.toFixed(1)},${b.z.toFixed(1)} (${Math.hypot(b.x - pod.x, b.z - pod.z).toFixed(1)} m from the pod) paid ${JSON.stringify(cost)}; stores now ${JSON.stringify(stockOf(g).items)}`);
        return ct?.label ?? 'crate';
      }
      return 'crate: no room in reach';
    },
    crateHas: () => {
      const st = (g as unknown as { storage?: Storage }).storage; if (!st) return null;
      const o: Record<string, Record<string, number>> = {};
      for (const ct of st.containers) { const m: Record<string, number> = {}; for (const e of ct.contents()) m[e.item] = (m[e.item] ?? 0) + e.n; o[ct.label] = m; }
      const hold: Record<string, number> = {}; for (const e of st.hold.contents()) hold[e.item] = (hold[e.item] ?? 0) + e.n; o['POD HOLD'] = hold;
      return o;
    },
    droneMine: () => {
      const R = g.region, pod = c.pod, arm = c.arms.find((a) => a.kind === 'manipulator');
      const seams = R.deposits.map((d, i) => ({ d, i })).filter(({ d }) => d.amount > 0 && !d.hidden && (d.tier ?? 0) === 0 && d.item === 'ore')
        // the seam's near edge (what the grab can work: within its radius plus the pick pad)
        .map(({ d }) => { const dd = Math.hypot(d.x - pod.x, d.z - pod.z), k = Math.max(0, dd - d.r - 0.2) / (dd || 1); return { d, x: pod.x + (d.x - pod.x) * k, z: pod.z + (d.z - pod.z) * k }; })
        .filter((s) => !arm?.inReach(s.x, s.z) && c.signalAt(s.x, s.z) >= 0.6)
        .sort((a, b) => Math.hypot(a.x - pod.x, a.z - pod.z) - Math.hypot(b.x - pod.x, b.z - pod.z));
      const s = seams[0]; if (!s) return 'no soft ore seam in signal range';
      const why = c.salvage.mineFar(s.x, s.z);
      console.log(`ROBOT DRONE MINE ${s.d.item} seam at ${s.d.x.toFixed(0)},${s.d.z.toFixed(0)} (${Math.hypot(s.x - pod.x, s.z - pod.z).toFixed(1)} m out, signal ${c.signalAt(s.x, s.z).toFixed(2)}, arm reach ${arm?.reach.toFixed(1)}, seam holds ${Math.round(s.d.amount)}): ${why || 'ordered'}`);
      return why || { x: s.x, z: s.z, amount: s.d.amount };
    },
    flat: () => { const d = c.drones.find((q) => q.kind === 'carrier'); if (!d) return 'no carrier'; d.battery = 0.01; return d.name; },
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
