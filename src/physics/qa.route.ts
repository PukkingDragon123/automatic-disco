// ?test=physics: the physics engine in the real game (story off): Rapier on the region's terrain, trees sawn and
// felled, bucked into logs, crates dropped on them, a brick wall blown apart, the claw's own felling path, and the
// 300-body budget timed. Once Rapier is up the route stages its ground (a finished brick room beside the pod, five
// trees picked for felling) and logs "PHYSICS ..." lines; window.__phys drives the checks and the screenshots from
// {eval} steps. The colony and the physics are stepped synchronously; hold(true) pauses the game so a shot holds still.
//   __phys.ready              staged (Rapier up, the room and the trees picked)
//   __phys.saw(k)             tree k sawn stroke by stroke (the claw's strokes: chips, the lean) until it goes
//   __phys.tilt(k, rad)       step until tree k leans past rad (mid-fall)
//   __phys.run(s)             step s sim seconds (colony + physics)
//   __phys.fell5()            all five sawn and felled, run until they are down            ("PHYSICS FELL")
//   __phys.buck(k)            tree k bucked into logs up to its crown                      ("PHYSICS BUCK")
//   __phys.crates(n)          n wooden crates dropped onto the felled trunks; crateCheck()  ("PHYSICS CRATES")
//   __phys.blast()            a charge against the room's wall; wallCheck() once settled   ("PHYSICS WALL")
//   __phys.bench()            300 bodies dropped in a heap in a world of their own, every step timed ("PHYSICS BENCH")
//   __phys.claw()             the manipulator arm saws a tree in its reach, bucks it and picks the logs ("PHYSICS CLAW")
//   __phys.look(x, z, d, yawDeg, pitchDeg?, lift?)  lookTree(k, d, side?)  lookWall(d)  lookLogs(k, d)  lookClaw(d)
//   __phys.all()              every check in order
// Params: &seed=11 &biome=meadow
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Colony } from '../colony/colony';
import type { Room } from '../rooms/rooms';
import type { Felled } from '../world/fell';
import { whenPhysics, type Physics } from './system';
import { loadRapier } from './rapier';
import { PhysicsWorld, G, STEP, type PBody, type Shape } from './world';
import { Mesher } from '../world/resources3d/mesh';
import { crateBox } from '../world/resources3d/forms';
import { meshesOf } from '../world/resources3d/mats';
import { outline } from '../rooms/grid';
import { SHELL_MATS } from '../rooms/materials';
import { vfx2d } from '../game/vfx2d';
import { sfx } from '../audio/audio';
import { plant3dMaterial } from '../world/floraGL';

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 11), biome = (P.get('biome') ?? 'meadow') as import('../world/region').BiomeKey;
  const { Game } = await import('../game/game');
  const { roomsOf } = await import('../rooms/system');
  for (const k of [`oddworld.colony.${seed}`, `oddworld.fell.${seed}`, `oddworld.shells.${seed}`]) { try { localStorage.removeItem(k); } catch { /* storage off */ } }
  const g = new Game(engine, input, { seed, biome, story: false });
  engine.setScreen(g);
  const c = g.colony as Colony;
  g.cam.edgePan = false;
  const t0 = performance.now();
  const lines: string[] = [];
  const log = (s: string) => { lines.push(s); console.log(s); return s; };
  // events seen
  const seen: Record<string, number> = {};
  for (const e of ['tree-cut', 'tree-falling', 'tree-crash', 'log-bucked', 'log-picked', 'tree-limbed', 'tree-cleared', 'wall-broken', 'chunk-salvaged']) g.on(e, () => { seen[e] = (seen[e] ?? 0) + 1; });
  const Q: Record<string, unknown> = { ready: false, seen, lines };
  (window as unknown as { __phys: unknown }).__phys = Q;

  void whenPhysics(g).then((Ph: Physics) => {
    log(`PHYSICS READY Rapier up ${(performance.now() - t0).toFixed(0)} ms after the game; terrain ${g.region.N} x ${g.region.N} heightfield`);
    const pod = c.pod, F = g.world.flora, fell = Ph.fell, W = Ph.world;
    const gy = (x: number, z: number) => g.region.heightAt(Math.max(0, Math.min(g.region.N - 0.01, x)), Math.max(0, Math.min(g.region.N - 0.01, z)));
    // the colony and the physics stepped synchronously (the fog of war follows every quarter second as in play)
    const step = (s: number, dt = 1 / 30) => { let v = 0; for (let t = 0; t < s - 1e-9; t += dt) { c.update(dt, dt); g.world.time += dt; Ph.advance(); if ((v += dt) >= 0.25) { v = 0; g.vision.update(0.25, true); } } g.vision.update(0, true); };

    // ---------------------------------------------------------------- the ground: a brick room beside the pod
    const sys = roomsOf(g);
    let room: Room | null = null;
    if (sys) {
      for (let k = 0; k < 120 && !room; k++) {
        const a = (k / 12) * Math.PI * 2 + 0.4, rr = 9 + Math.floor(k / 12) * 1.5;
        const o = outline({ x: Math.floor(pod.x + Math.sin(a) * rr) - 2, z: Math.floor(pod.z + Math.cos(a) * rr) - 1, w: 4, d: 3 });
        if (!sys.siteWhy(o)) room = sys.place(o, 'brick');
      }
      if (room) { for (const [id, n] of Object.entries(room.shell.need)) room.shell.deliver(id, Math.ceil(n - 1e-6)); room.shell.layAll(); }
    }
    const rc = room ? { x: room.outline.rects[0].x + room.outline.rects[0].w / 2, z: room.outline.rects[0].z + room.outline.rects[0].d / 2 } : null;
    log(`PHYSICS STAGE ${room ? `brick room ${room.label()} at ${rc!.x.toFixed(1)},${rc!.z.toFixed(1)}, ${room.shell.stageName()}` : 'no room (no flat ground)'}; pod at ${pod.x.toFixed(1)},${pod.z.toFixed(1)}`);

    // ---------------------------------------------------------------- five trees: the biggest 11-30 m out, apart
    // the shots see past the fog of war (the trees fall away from the pod, out of its sight)
    g.vision.revealAll = true; g.vision.update(0, true);
    const cand: { i: number; d: number; h: number; s: number }[] = [];
    F.near(pod.x, pod.z, 26, (i, d2) => {
      const sp = F.species[F.sp[i]]; if (!sp?.tree || F.bio[i] <= 0.5) return;
      const d = Math.sqrt(d2); if (d < 10) return;
      if (rc && Math.hypot(F.x[i] - rc.x, F.z[i] - rc.z) < 8) return;
      const h = F.crown(i).h; if (h < 4) return;
      // a tree standing clear of others, so its fall is seen whole
      let crowd = 0; F.near(F.x[i], F.z[i], 4, (j) => { if (j !== i && F.species[F.sp[j]]?.tree && F.bio[j] > 0.3) crowd++; });
      cand.push({ i, d, h, s: Math.min(h, 12) + F.crown(i).r * 1.5 - crowd * 1.5 - Math.max(0, d - 18) * 0.3 });
    });
    cand.sort((a, b) => b.s - a.s);
    const trees: number[] = [];
    for (const q of cand) { if (trees.length >= 5) break; if (trees.every((j) => Math.hypot(F.x[j] - F.x[q.i], F.z[j] - F.z[q.i]) > 6)) trees.push(q.i); }
    // the felling sites cleared of brush (anything but trees over 0.9 m within the fall's reach), so the shots see the
    // trunks and logs on the ground
    let brush = 0;
    for (const i of trees) {
      const H = F.crown(i).h;
      F.near(F.x[i], F.z[i], H + 2.5, (j) => { if (j === i || F.bio[j] <= 0 || F.species[F.sp[j]]?.tree) return; if (F.crown(j).h > 0.9) { F.remove(j); brush++; } });
    }
    log(`PHYSICS TREES ${trees.length} picked (${brush} brush plants cleared round them): ${trees.map((i) => `${F.species[F.sp[i]].name} ${F.crown(i).h.toFixed(1)} m at ${Math.hypot(F.x[i] - pod.x, F.z[i] - pod.z).toFixed(0)} m`).join(', ')}`);
    const rec = (k: number): Felled | null => fell.byPlant.get(trees[k]) ?? null;
    const tiltOf = (b: PBody | null) => (b ? Math.acos(Math.max(-1, Math.min(1, new THREE.Vector3(0, 1, 0).applyQuaternion(b.quat).y))) : 0);

    // ---------------------------------------------------------------- the camera for the shots
    const cam = g.cam as unknown as { pitch: (d?: number) => number; ground: (x: number, z: number) => number };
    const ground0 = cam.ground.bind(g.cam); let lift = 0, pitchQ: number | null = null;
    const pitch0 = g.cam.pitch.bind(g.cam);
    cam.ground = (x, z) => ground0(x, z) + lift;
    cam.pitch = (d) => pitchQ ?? pitch0(d);
    g.cam.minDist = 4;
    const look = (x: number, z: number, d = 14, yawDeg?: number, pitchDeg?: number, up = 0) => {
      lift = up; pitchQ = pitchDeg === undefined ? null : (pitchDeg * Math.PI) / 180;
      g.cam.lookAt(x, z, true); g.cam.target.y = cam.ground(x, z);
      g.cam.dist = g.cam.distGoal = d;
      if (yawDeg !== undefined) g.cam.yaw = g.cam.yawGoal = (yawDeg * Math.PI) / 180;
      return [x, z];
    };
    /** from the side of tree k's fall (a little behind the stump) */
    /** framed from the side of the tree as it is now (standing, leaning, falling or lying): the middle of stump to crown */
    const lookTree = (k: number, d?: number, side = 1, pitchDeg = 22) => {
      const t = rec(k), i = trees[k]; if (i === undefined) return null;
      const H = t?.sh.H ?? F.crown(i).h, dir = t?.dir ?? new THREE.Vector3(F.x[i] - pod.x, 0, F.z[i] - pod.z).normalize();
      const base = new THREE.Vector3(F.x[i], gy(F.x[i], F.z[i]), F.z[i]);
      const top = t?.body ? t.body.toWorld({ x: t.sh.crown.x, y: t.sh.crown.y, z: t.sh.crown.z }, new THREE.Vector3()) : base.clone().add(new THREE.Vector3(0, H * 0.75, 0));
      const mid = base.clone().lerp(top, 0.5);
      const hx = top.x - base.x, hz = top.z - base.z, hl = Math.hypot(hx, hz);
      const ax = hl > 0.8 ? hx / hl : dir.x, az = hl > 0.8 ? hz / hl : dir.z;
      const ox = az * side * 0.94 - ax * 0.34, oz = -ax * side * 0.94 - az * 0.34;
      const span = Math.max(H * 0.8, base.distanceTo(top) * 1.25);
      return look(mid.x, mid.z, d ?? span * 1.5 + 3, (Math.atan2(ox, oz) * 180) / Math.PI, pitchDeg, Math.max(0, mid.y - gy(mid.x, mid.z) - 0.5));
    };
    /** the crates as they lie */
    const lookCrates = (d = 9) => {
      const c0 = new THREE.Vector3(); let n = 0; for (const b of crates) if (!b.removed) { c0.add(b.pos); n++; }
      if (!n) return null; c0.multiplyScalar(1 / n);
      return look(c0.x, c0.z, d, (Math.atan2(c0.x - pod.x, c0.z - pod.z) * 180) / Math.PI + 30, 34, 0);
    };

    // ---------------------------------------------------------------- felling
    const saw = (k: number) => {
      const i = trees[k]; if (i === undefined) return 'no tree';
      let n = 0, t: Felled | null = null;
      do { t = fell.stroke(i, pod); n++; if (t?.phase === 'cut') step(0.7); } while (t && t.phase === 'cut' && n < 8);
      return { strokes: n, phase: t?.phase ?? 'not a tree', lean: t ? +t.lean.toFixed(3) : 0 };
    };
    const tilt = (k: number, rad: number, max = 8) => { let s = 0; const t = rec(k); while (t && t.phase === 'falling' && tiltOf(t.body) < rad && s < max) { step(1 / 30); s += 1 / 30; } return { s: +s.toFixed(2), tilt: +tiltOf(t?.body ?? null).toFixed(2), phase: t?.phase }; };
    const fellCheck = () => {
      // down: at rest with the top of its stem low (lying on the ground, or hung on its crown or a neighbour)
      const out = trees.map((_, k) => {
        const t = rec(k); if (!t) return null;
        const top = t.body ? t.body.toWorld(t.axisAt(t.sh.stemTop), new THREE.Vector3()) : null;
        return { phase: t.phase, tilt: tiltOf(t.body), top: top ? top.y - gy(top.x, top.z) : 99, H: t.sh.H, crash: t.crashT };
      });
      const down = out.filter((o) => o && o.phase === 'down' && o.top < o.H * 0.55).length, early = out.filter((o) => o && o.crash > 0 && o.crash < 8.5).length;
      const ok = trees.length === 5 && down === 5 && early === 5 && (seen['tree-crash'] ?? 0) >= 5 && (seen['tree-falling'] ?? 0) >= 5;
      return log(`PHYSICS FELL ${ok ? 'PASS' : 'FAIL'}: ${down}/5 down (tilt ${out.map((o) => (o ? (o.tilt * 57.3).toFixed(0) : '-')).join('/')} deg, stem top ${out.map((o) => (o ? `${o.top.toFixed(1)}/${o.H.toFixed(1)}` : '-')).join(' ')} m), ${early}/5 crashed on their own fall (crash at ${out.map((o) => (o ? o.crash.toFixed(1) : '-')).join('/')} s); events falling ${seen['tree-falling'] ?? 0}, crash ${seen['tree-crash'] ?? 0}; live bodies ${W.liveCount}`);
    };
    const fell5 = () => {
      for (let k = 0; k < trees.length; k++) { const t = rec(k); if (!t || t.phase === 'cut') { saw(k); step(0.4); } }
      let s = 0; while (s < 14 && trees.some((_, k) => rec(k)?.phase !== 'down')) { step(0.5); s += 0.5; }
      return fellCheck();
    };
    const buck = (k: number) => {
      const t = rec(k); if (!t || t.phase !== 'down') return `tree ${k} is not down (${t?.phase})`;
      let n = 0; const l0 = seen['log-bucked'] ?? 0;
      while (!t.limbed && n < 12) { fell.buck(t); step(0.6); n++; }
      step(2.5);
      const logs = t.logs, items = logs.reduce((a, l) => a + l.n, 0);
      const ok = t.limbed && logs.length >= 1 && items >= 1 && logs.every((l) => l.body.pos.y - gy(l.body.pos.x, l.body.pos.z) > -0.1);
      return log(`PHYSICS BUCK ${ok ? 'PASS' : 'FAIL'}: tree ${k} (${t.sp.name}, ${t.sh.H.toFixed(1)} m) bucked into ${logs.length} logs (${(seen['log-bucked'] ?? 0) - l0} events) worth ${items} Log Wood: ${logs.map((l) => `${l.L.toFixed(2)} m x r${l.r.toFixed(2)} = ${l.n} lying at ${(Math.asin(Math.min(1, Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(l.body.quat).y))) * 57.3).toFixed(0)} deg`).join(', ')}; limbed ${t.limbed}`);
    };

    // ---------------------------------------------------------------- crates
    const crateParts = (() => { const M = new Mesher(); crateBox(M, 0.24, 0.18, 0.2); return M.build(); })();
    const crates: PBody[] = [];
    const dropCrates = (n = 12) => {
      // over the first felled trunks, else over the first tree's spot
      const spots: THREE.Vector3[] = [];
      for (let k = 0; k < trees.length; k++) { const t = rec(k); if (t?.body && !t.limbed) spots.push(t.body.toWorld(t.axisAt(t.lo + (t.sh.boleTop - t.lo) * 0.5), new THREE.Vector3())); }
      if (!spots.length && trees.length) spots.push(new THREE.Vector3(F.x[trees[0]], 0, F.z[trees[0]]));
      for (let k = 0; k < n; k++) {
        const s = spots[0], x = s.x + (Math.random() - 0.5) * 1.2, z = s.z + (Math.random() - 0.5) * 1.2;
        const o = new THREE.Group(), m = meshesOf(crateParts); m.scale.setScalar(3); m.position.y = -0.27; o.add(m);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28));
        const b = W.addBody({ kind: 'crate', pos: { x, y: gy(x, z) + 3 + k * 0.7, z }, rot: q, shapes: [{ shape: { t: 'box', hx: 0.36, hy: 0.27, hz: 0.3 } }], density: 260, friction: 0.7, restitution: 0.15, obj: o, group: G.ITEM, events: true, expire: 'freeze' });
        W.onContact(b, (ct) => { if (ct.started && ct.speed > 1.5) { const v = g.audible(ct.point.x, ct.point.z) * Math.min(1, ct.speed / 6); if (v > 0.03) sfx('hit', 0.9, v * 0.4); } });
        crates.push(b);
      }
      return crates.length;
    };
    const crateCheck = () => {
      const live = crates.filter((b) => !b.removed);
      const rest = live.filter((b) => b.sleeping || b.frozen || b.speed() < 0.05).length;
      const under = live.filter((b) => b.pos.y - gy(b.pos.x, b.pos.z) < -0.15).length;
      const onLogs = live.filter((b) => b.pos.y - gy(b.pos.x, b.pos.z) > 0.5).length;
      const ok = live.length === crates.length && rest === live.length && under === 0;
      return log(`PHYSICS CRATES ${ok ? 'PASS' : 'FAIL'}: ${live.length} dropped, ${rest} at rest, ${under} under the ground, ${onLogs} lying on trunks or each other`);
    };

    // ---------------------------------------------------------------- the wall
    const wallSeg = () => {
      if (!room) return null;
      const segs = room.shell.plan.segs.filter((s) => !s.corner0 && !s.corner1 && !room!.openings.some((o) => o.seg === s.key));
      // the side facing the pod (where the camera stands), its middle
      segs.sort((a, b) => ((b.nx * (pod.x - b.mx) + b.nz * (pod.z - b.mz)) / Math.hypot(pod.x - b.mx, pod.z - b.mz) - (a.nx * (pod.x - a.mx) + a.nz * (pod.z - a.mz)) / Math.hypot(pod.x - a.mx, pod.z - a.mz)));
      const face = segs.filter((s) => s.side === segs[0].side);
      return face[Math.floor(face.length / 2)] ?? segs[0] ?? null;
    };
    let chunks0 = 0;
    const blast = (power = 30) => {
      const s = wallSeg(); if (!s || !room) return 'no wall';
      const at = new THREE.Vector3(s.mx + s.nx * 0.9, room.y + 1.1, s.mz + s.nz * 0.9);
      chunks0 = Ph.shells.chunks.length;
      W.explode(at, 4.5, power);
      sfx('blast', 1, Math.min(1, g.audible(at.x, at.z) * 1.2));
      // the charge going off (light, smoke, the shock ring on the ground, grit)
      Ph.chips.spray('stone', at, 16, { speed: 7, spread: 0.9, up: 1.5 });
      vfx2d.play('shock', at.x, gy(at.x, at.z) + 0.05, at.z, { scale: 2.2, flat: true });
      vfx2d.play('dust', at.x, gy(at.x, at.z) + 0.3, at.z, { scale: 2.4, ramp: 'soil' });
      for (let k = 0; k < 3; k++) vfx2d.play('smoke', at.x + (Math.random() - 0.5), at.y + k * 0.5, at.z + (Math.random() - 0.5), { scale: 2.6 + k * 0.5, delay: 0.05 + k * 0.08 });
      Ph.chips.spray('dirt', { x: at.x, y: gy(at.x, at.z) + 0.1, z: at.z }, 14, { speed: 5, spread: 0.9, up: 2 });
      return { broken: [...room.shell.broken], chunks: Ph.shells.chunks.length - chunks0 };
    };
    const wallCheck = () => {
      if (!room) return log('PHYSICS WALL FAIL: no room');
      const ch = Ph.shells.chunks.slice(chunks0), still = () => ch.filter((q) => q.body.sleeping || q.body.frozen || q.body.speed() < 0.1).length;
      // a chunk still rocking on the pile gets up to 6 s more to come to rest
      let waited = 0; while (still() < ch.length && waited < 6) { step(0.5); waited += 0.5; }
      const rest = still();
      // (a chunk's origin is the middle of its wall metre: where it lies is its centre of mass)
      const lowOf = (q: typeof ch[number]) => { const p = q.body.com(); return p.y - gy(p.x, p.z); };
      const low = ch.filter((q) => lowOf(q) < -0.2), under = low.length, carry = ch.reduce((a, q) => a + q.n, 0);
      if (low.length) log(`PHYSICS WALL low chunks: ${low.map((q) => `${lowOf(q).toFixed(2)} m (size ${q.size.toFixed(2)})`).join(', ')}`);
      // salvage: the claw's source at a carrying chunk gives its item; a plain one crumbles
      const arm = c.arms[0];
      const big = ch.find((q) => q.n > 0), small = ch.find((q) => q.n === 0);
      let got = 0, crumble = -1;
      if (big && arm) { const bp = big.body.com(), e = Ph.shells.provider(bp.x, bp.z); const r = e?.done(new THREE.Vector3(), arm); const n = typeof r === 'number' ? r : r?.n ?? 0; got = n; if (r && typeof r !== 'number') r.obj?.removeFromParent(); }
      if (small && arm) { const sp2 = small.body.com(), e = Ph.shells.provider(sp2.x, sp2.z); const r = e?.done(new THREE.Vector3(), arm); crumble = typeof r === 'number' ? r : r?.n ?? 0; }
      const broken = room.shell.broken.size;
      const expect = Math.floor(broken * 0.5 * 0.85 + 1e-6);
      const ok = broken >= 1 && ch.length >= broken * 4 && rest === ch.length && under === 0 && carry === expect && got === 1 && crumble === 0 && (seen['wall-broken'] ?? 0) === broken;
      return log(`PHYSICS WALL ${ok ? 'PASS' : 'FAIL'}: ${broken} brick wall metres broken into ${ch.length} chunks (${rest} at rest${waited ? ` after ${waited.toFixed(1)} s more` : ''}, ${under} under ground); ${carry} chunks carry a ${SHELL_MATS[room.mat].item} each = half the frame and cladding (${expect} expected); salvaging one gave ${got}, a plain chunk crumbled (${crumble}); room ${room.shell.stageName()}, enclosed ${room.classify().text}`);
    };

    // ---------------------------------------------------------------- the budget: 300 bodies timed
    const bench = async () => {
      const R = await loadRapier();
      const B = new PhysicsWorld(R, { N: g.region.N, h: g.region.h }, null);
      const cx = Math.min(g.region.N - 12, Math.max(12, pod.x + 30)), cz = Math.min(g.region.N - 12, Math.max(12, pod.z));
      const shapes: Shape[] = [
        { t: 'box', hx: 0.3, hy: 0.25, hz: 0.25 }, { t: 'ball', r: 0.25 }, { t: 'capsule', hh: 0.35, r: 0.18 },
        { t: 'hull', pts: new Float32Array([-0.3, -0.2, -0.25, 0.32, -0.18, -0.2, 0.05, -0.22, 0.3, -0.2, 0.25, 0.1, 0.25, 0.2, -0.05, 0.0, 0.3, 0.05]) },
      ];
      for (let k = 0; k < 300; k++) {
        const x = cx + ((k % 10) - 4.5) * 0.75 + (Math.random() - 0.5) * 0.2, z = cz + ((Math.floor(k / 10) % 10) - 4.5) * 0.75 + (Math.random() - 0.5) * 0.2;
        B.addBody({ kind: 'bench', pos: { x, y: gy(x, z) + 1 + Math.floor(k / 100) * 0.8 + Math.random() * 0.3, z }, rot: { x: Math.random() - 0.5, y: Math.random() - 0.5, z: 0, w: 1 }, shapes: [{ shape: shapes[k % 4] }], density: 400, group: G.DEBRIS, events: true });
      }
      const times: number[] = []; let awakeMax = 0, awakeSum = 0;
      for (let k = 0; k < 240; k++) { const a = performance.now(); B.update(STEP); times.push(performance.now() - a); awakeSum += B.stats.awake; awakeMax = Math.max(awakeMax, B.stats.awake); }
      const first = times.slice(0, 180), avg = first.reduce((a, b) => a + b, 0) / first.length, sorted = [...first].sort((a, b) => a - b), p95 = sorted[Math.floor(sorted.length * 0.95)];
      const live = B.liveCount; B.dispose();
      const ok = live === 300 && avg < 4;
      return log(`PHYSICS BENCH ${ok ? 'PASS' : 'FAIL'}: ${live} live bodies (boxes, balls, capsules, hulls) dropped in a heap: step avg ${avg.toFixed(2)} ms over the first 3 s (p95 ${p95.toFixed(2)}, max ${sorted[sorted.length - 1].toFixed(2)}), awake up to ${awakeMax} (mean ${(awakeSum / 240).toFixed(0)}); budget 4 ms`);
    };

    // ---------------------------------------------------------------- the claw's own path
    const claw = (s = 120) => {
      const arm = c.arms.find((a) => a.kind === 'manipulator'); if (!arm) return log('PHYSICS CLAW FAIL: no manipulator');
      const spots: { x: number; z: number; r: number }[] = [];
      for (let r = 3.2; r <= arm.reach - 0.2; r += 0.4) for (let a = 0; a < 64; a++) {
        const x = pod.x + Math.sin((a / 64) * Math.PI * 2) * r, z = pod.z + Math.cos((a / 64) * Math.PI * 2) * r;
        if (!arm.inReach(x, z)) continue;
        const so = c.salvage.sourceAt(x, z); if (typeof so !== 'string' && so.k === 'tree') spots.push({ x, z, r });
      }
      spots.sort((p, q) => Math.abs(p.r - 5.2) - Math.abs(q.r - 5.2));
      // none standing in the arm's reach in this world: plant one there (one of the test trees' species), its ground
      // cleared like the felling sites
      if (!spots.length) {
        const kind = F.sp[trees[0]], hd = arm.hpt.angle + pod.yaw;
        for (const da of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) {
          const x = pod.x + Math.sin(hd + da) * 5.2, z = pod.z + Math.cos(hd + da) * 5.2;
          if (!arm.inReach(x, z) || g.region.isWater(x, z) || fell.trees.some((q) => Math.hypot(q.base.x - x, q.base.z - z) < 3)) continue;
          const gone: number[] = []; F.near(x, z, 2.5, (j) => { if (F.bio[j] > 0) gone.push(j); }); for (const j of gone) F.remove(j);
          const i = F.addPlant(kind, 977 + fell.trees.length, x, z); if (i < 0) break;
          // the arm works what the salvage finds there: a tree on an ore seam would send it to the seam instead
          const so = c.salvage.sourceAt(x, z); if (typeof so === 'string' || so.k !== 'tree' || so.i !== i) { F.remove(i); continue; }
          log(`PHYSICS CLAW planted a ${F.species[kind]?.name ?? 'tree'} in the arm's reach (${(da * 57.3).toFixed(0)} deg off its heading, 5.2 m out)`);
          spots.push({ x, z, r: 5.2 });
          break;
        }
      }
      const sp = spots[0]; if (!sp) return log('PHYSICS CLAW SKIP: no tree in the claw\'s reach');
      const w0 = c.stock.count('wood'), e0 = { ...seen };
      const alerts: string[] = [], a0 = c.alert.bind(c);
      (c as unknown as { alert: (...a: unknown[]) => unknown }).alert = (...a: unknown[]) => { alerts.push(String(a[0])); return (a0 as (...x: unknown[]) => unknown)(...a); };
      // the arm's ground round the tree before it is cut: for each fall heading the felling aim tries (straight away
      // from the pod, then 20 degrees at a time either way), how many points of a lying bole 0.8-2.0 m out it reaches
      const s0 = c.salvage.sourceAt(sp.x, sp.z), ti = typeof s0 !== 'string' && s0.k === 'tree' ? s0.i : -1;
      const envl = ti < 0 ? '' : (() => {
        const bx = F.x[ti], bz = F.z[ti], a0 = Math.atan2(bz - pod.z, bx - pod.x), o: string[] = [];
        for (let k = -7; k <= 7; k++) { const a = a0 + k * 0.35; let n = 0; for (let y = 0.8; y <= 2.01; y += 0.4) if (arm.inReach(bx + Math.cos(a) * y, bz + Math.sin(a) * y)) n++; o.push(String(n)); }
        const hd = arm.hpt.angle + pod.yaw, ab = Math.atan2(bx - pod.x, bz - pod.z) - hd;
        return `reach by heading (-140..140 deg, of 4) ${o.join('')}; the base ${(Math.atan2(Math.sin(ab), Math.cos(ab)) * 57.3).toFixed(0)} deg off the arm's heading, base in reach ${arm.inReach(bx, bz)}`;
      })();
      const why = c.salvage.mineAt(arm, sp.x, sp.z); if (why) return log(`PHYSICS CLAW FAIL: ${why}`);
      const phases: string[] = []; let t = 0, last = '';
      const tr = () => fell.trees.find((q) => Math.hypot(q.base.x - sp.x, q.base.z - sp.z) < 1.5);
      // what the trunk touched in its first seconds down and how fast it went (a trunk thrown far is a bad overlap)
      const hits: string[] = []; let hooked = false, vmax = 0, fellT = -1;
      while (t < s && (arm.job || t < 2)) {
        if (fellT >= 0 && t - fellT < 4) {
          for (let k = 0; k < 15; k++) { step(1 / 30); const q = tr(); if (q?.body) vmax = Math.max(vmax, q.body.speed()); }
          t += 0.5;
        } else { step(0.5); t += 0.5; }
        const q = tr(), ph = q ? q.phase : 'standing'; if (ph !== last) { phases.push(`${ph}@${t.toFixed(0)}s`); last = ph; }
        if (q?.body && !hooked) {
          hooked = true; fellT = t;
          W.onContact(q.body, (ct) => { if (ct.started && hits.length < 12) hits.push(`${ct.otherKind}@${(t - fellT).toFixed(1)}s ${ct.speed.toFixed(1)}`); });
        }
      }
      if (hooked) log(`PHYSICS CLAW trace: top speed ${vmax.toFixed(1)} m/s in its first 4 s down; touched ${hits.join(', ') || 'nothing'}`);
      step(3);
      const d = (k: string) => (seen[k] ?? 0) - (e0[k] ?? 0), wood = c.stock.count('wood') - w0;
      const ok = d('tree-falling') === 1 && d('tree-crash') === 1 && d('log-bucked') >= 1 && d('log-picked') >= 1 && wood >= 1;
      (c as unknown as { alert: unknown }).alert = a0;
      // where the tree went: its base from the pod, the fall against straight away, the bucking cuts in reach
      const ft = tr(), diag = ft ? (() => {
        const bd = Math.hypot(ft.base.x - pod.x, ft.base.z - pod.z), away = Math.atan2(ft.base.z - pod.z, ft.base.x - pod.x), fa = Math.atan2(ft.dir.z, ft.dir.x);
        const turn = Math.atan2(Math.sin(fa - away), Math.cos(fa - away)) * 57.3;
        const pts: string[] = [];
        for (let y = ft.sh.cutY + 1.3; y < ft.sh.boleTop + 0.01; y += 1.3) { const p = ft.body ? ft.body.toWorld(ft.axisAt(y), new THREE.Vector3()) : ft.base; pts.push(arm.inReach(p.x, p.z) ? 'in' : 'out'); }
        // how it really lies: the bole's heading against the aim, the butt from the pod, the bole in reach every 0.3 m
        let lie = '';
        if (ft.body) {
          const a = ft.body.toWorld(ft.axisAt(ft.lo), new THREE.Vector3()), e = ft.body.toWorld(ft.axisAt(ft.sh.boleTop), new THREE.Vector3());
          const la = Math.atan2(e.z - a.z, e.x - a.x), dd = Math.atan2(Math.sin(la - fa), Math.cos(la - fa)) * 57.3, bits: string[] = [];
          for (let y = ft.lo; y <= ft.sh.boleTop + 0.01; y += 0.3) { const p = ft.body.toWorld(ft.axisAt(y), new THREE.Vector3()); bits.push(arm.inReach(p.x, p.z) ? '1' : '0'); }
          lie = `; lies ${dd.toFixed(0)} deg off its aim, butt ${Math.hypot(a.x - pod.x, a.z - pod.z).toFixed(1)} m and top of the bole ${Math.hypot(e.x - pod.x, e.z - pod.z).toFixed(1)} m from the pod, ${(a.y - gy(a.x, a.z)).toFixed(2)}/${(e.y - gy(e.x, e.z)).toFixed(2)} m up, bole in reach ${bits.join('')}`;
        }
        return `base ${bd.toFixed(1)} m from the pod, fell ${turn.toFixed(0)} deg off straight away, bole ${ft.sh.cutY.toFixed(1)}-${ft.sh.boleTop.toFixed(1)} m, cuts ${pts.join('/') || 'none'}${lie}; ${envl}`;
      })() : 'no tree';
      return log(`PHYSICS CLAW ${ok ? 'PASS' : 'FAIL'}: the arm at ${sp.r.toFixed(1)} m: ${phases.join(' > ')}; bucked ${d('log-bucked')}, picked ${d('log-picked')}, +${wood} Log Wood in the stores in ${t.toFixed(0)} s${arm.job ? ' (still working)' : ''}; ${diag}; alerts: ${alerts.join(' | ') || 'none'}`);
    };

    Object.assign(Q, {
      g, c, Ph, room, trees, rec, step,
      run: (s: number) => { step(s); return { t: +g.world.time.toFixed(1), live: W.liveCount, stats: W.stats }; },
      hold: (on = true) => { g.paused = on; return on; },
      saw, tilt, fell5, fellCheck, buck,
      crates: dropCrates, crateCheck, blast, wallCheck, bench, claw,
      look, lookTree, lookCrates,
      lookWall: (d = 9, side = 0.5, pitchDeg = 24) => { const s = wallSeg(); if (!s || !room) return null; const ox = s.nx + s.dx * side, oz = s.nz + s.dz * side; return look(s.mx + s.nx * 0.6, s.mz + s.nz * 0.6, d, (Math.atan2(ox, oz) * 180) / Math.PI, pitchDeg, 0.6); },
      // the logs from the side of the first one as it lies (side-on, a little from its butt end)
      lookLogs: (k: number, d = 9) => {
        const t = rec(k); if (!t) return null;
        const p = t.logs.length ? t.logs.reduce((a, l) => a.add(l.body.pos), new THREE.Vector3()).multiplyScalar(1 / t.logs.length) : t.base;
        const l0 = t.logs[0], ax = l0 ? l0.body.toWorld({ x: 1, y: 0, z: 0 }, new THREE.Vector3()).sub(l0.body.pos) : t.dir.clone(), al = Math.hypot(ax.x, ax.z) || 1;
        const ux = ax.x / al, uz = ax.z / al, ox = uz * 0.94 - ux * 0.34, oz = -ux * 0.94 - uz * 0.34;
        return look(p.x, p.z, d, (Math.atan2(ox, oz) * 180) / Math.PI, 30, 0.2);
      },
      // why a felled crown could be missing: the leaf kinds in tree k's model, its clip, the cutaway's focus; 'nocut'
      // holds the canopy cutaway off (and 'cut' gives it back), 'noclip' draws the tree with the plain flora material,
      // 'state' points its instance at a living plant's state
      leafProbe: (k = 0, mode = 'kinds') => {
        const t = rec(k); if (!t?.top) return null;
        const mesh = t.top as THREE.Mesh, geo = mesh.geometry as THREE.BufferGeometry, ap = geo.getAttribute('aP');
        const kinds: Record<number, number> = {}; for (let i = 0; i < ap.count; i++) { const q = Math.round(ap.getW(i)); kinds[q] = (kinds[q] ?? 0) + 1; }
        if (mode === 'nocut') { const cp = g.cam.cam.position; F.setCutOverride({ x: cp.x, y: cp.y + 80, z: cp.z, r0: 0.01, r1: 0.01 }); }
        if (mode === 'cut') F.setCutOverride(null);
        if (mode === 'noclip') {
          const pg = F.plantGeo(t.si, t.v, 0);
          if (pg) mesh.material = plant3dMaterial(F.U, F.tex.tex, { uH: pg.H, uFlex: 0.04, uPushK: 0, lod: { value: new THREE.Vector4(-2, -1, 1e9, 1e9 + 1) } }).mat;
        }
        if (mode === 'state') { const ib = geo.getAttribute('iB') as THREE.InstancedBufferAttribute; let j = 0; while (j < F.n && !(F.bio[j] > 0.5 && F.species[F.sp[j]]?.tree)) j++; ib.setY(0, j); ib.needsUpdate = true; }
        const U = F.U as Record<string, THREE.IUniform>, v4 = (n: string) => ((U[n]?.value as THREE.Vector4 | undefined)?.toArray() ?? []).map((x) => +x.toFixed(2));
        return { mode, phase: t.phase, kinds, clip: t.clip.toArray().map((x) => +x.toFixed(2)), fringe: U.uFringe?.value, seasonA: v4('uSeasonA'), seasonB: v4('uSeasonB'), cut: v4('uCut'), focus: (U.uFocus.value as THREE.Vector3).toArray().map((x) => +x.toFixed(1)), visible: mesh.visible, parent: !!mesh.parent?.parent };
      },
      // the claw's tree (the last one cut) seen from over the pod's side, looking out along the arm: the stump, what
      // is left of the trunk and the arm reaching in from below (the hull stays behind the camera)
      lookClaw: (d = 10) => {
        const T = fell.trees, t = T[T.length - 1]; if (!t) return null;
        const ux = t.base.x - pod.x, uz = t.base.z - pod.z, ul = Math.hypot(ux, uz) || 1;
        const e = t.body ? t.body.toWorld(t.axisAt(t.sh.boleTop), new THREE.Vector3()) : t.base;
        const cx = (t.base.x + e.x) / 2 + (ux / ul) * 0.8, cz = (t.base.z + e.z) / 2 + (uz / ul) * 0.8;
        look(cx, cz, d, (Math.atan2(-ux / ul + uz / ul * 0.3, -uz / ul - ux / ul * 0.3) * 180) / Math.PI, 52, 0.2);
        return [t.phase, t.logs.length, t.limbed, t.stripped];
      },
      clean: () => { if (!document.getElementById('phys-qa-css')) { const st = document.createElement('style'); st.id = 'phys-qa-css'; st.textContent = '.sub7{display:none!important}'; document.head.append(st); } return true; },
      all: async () => { fell5(); buck(0); dropCrates(12); step(6); crateCheck(); blast(); step(8); wallCheck(); await bench(); claw(); return lines; },
    });
    Q.ready = true;
    log(`PHYSICS STAGED: ${trees.length} trees, room ${room ? 'yes' : 'no'}; __phys ready`);
  }).catch((e) => console.error('PHYSICS FAIL: Rapier did not come up', e));
}
