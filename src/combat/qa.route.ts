// ?test=combat: the beast squads and the gore in the real game (story off). Once Rapier is up the route clears a
// yard beside the pod and stages TWENTY FIGHTER BEASTS (ten Bulwarks, ten Snapjacks: tame ranch beasts with the guard
// and scout jobs, so they are the troops roster) against a RIVAL RAID of twenty (Shellhunters, Knucklers, Cragstriders,
// Gallownecks of faction 'rival'), and logs "COMBAT ..." lines. window.__cq drives the shots from {eval} steps:
//   __cq.ready             staged
//   __cq.fight()           the squad (squad BRAVO, aggressive) is given an attack-move into the raid through the order
//                          book (troops: formation, orders), the raid charges the squad
//   __cq.cost(s)           s seconds of real frames timed: frame ms (mean, p95), and per frame the combat, gore, ragdoll
//                          and physics cost with the live counts ("COMBAT COST 20v20 ...")
//   __cq.lookFight()       the camera over the thick of the fight
//   __cq.ragdoll()         a raider in view takes a killing ram from the nearest beast; lookAt it
//   __cq.sever()           a raider is gored, then loses a leg (cut from its own mesh); lookAt the limb and the blood
//   __cq.corpse()          a raider killed in the pod's claw reach; once it lies still the claw butchers it:
//                          a tissue sample, the hide, meat, bone ("COMBAT CORPSE")
//   __cq.goreOff() / goreOn()  settings.gore 'off': the blood goes, a killing blow leaves no blood (ragdoll still)
//   __cq.hold(on)          pause the sim (a shot holds still);  __cq.stats()  the live counts
// Params: &seed=11
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import type { Colony } from '../colony/colony';
import { whenPhysics, type Physics } from '../physics/system';
import { ranchOf } from '../beasts/ranch';
import { ARCHETYPE, archetypeGenome } from '../beasts/archetypes';
import { findYard } from '../beasts/qa.game';
import { wildDesign } from '../life/design';
import { BEASTS } from '../life/bestiary';
import { allTroops } from '../troops/units';
import { setSettings } from '../settings';
import type { CombatApi } from './system';

const RAID = ['shellhunter', 'knuckler', 'cragstrider', 'gallowneck'];

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 11);
  const { Game } = await import('../game/game');
  for (const k of [`oddworld.colony.${seed}`, `oddworld.fell.${seed}`, `oddworld.shells.${seed}`]) { try { localStorage.removeItem(k); } catch { /* storage off */ } }
  setSettings({ gore: 'on' });
  const g = new Game(engine, input, { seed, biome: 'meadow', story: false });
  engine.setScreen(g);
  g.cam.edgePan = false;
  const lines: string[] = [];
  const log = (s: string) => { lines.push(s); console.log(s); return s; };
  const Q: Record<string, unknown> = { ready: false, lines };
  (window as unknown as { __cq: unknown }).__cq = Q;
  void whenPhysics(g).then((Ph) => stage(g, Ph, Q, log)).catch((e) => log(`COMBAT FAIL physics: ${e}`));
}

function stage(g: Game, Ph: Physics, Q: Record<string, unknown>, log: (s: string) => string) {
  const C = (g as unknown as { combat: CombatApi }).combat, R = ranchOf(g)!, W = g.world, col = g.colony as Colony, pod = col.pod;
  g.vision.revealAll = true; g.vision.update(0, true);
  // ---------------------------------------------------------------- the camera
  const cam = g.cam as unknown as { pitch: (d?: number) => number; ground: (x: number, z: number) => number };
  const ground0 = cam.ground.bind(g.cam), pitch0 = g.cam.pitch.bind(g.cam); let lift = 0, pitchQ: number | null = null;
  cam.ground = (x, z) => ground0(x, z) + lift;
  cam.pitch = (d) => pitchQ ?? pitch0(d);
  g.cam.minDist = 3;
  const look = (x: number, z: number, d = 14, yawDeg?: number, pitchDeg?: number, up = 0) => {
    lift = up; pitchQ = pitchDeg === undefined ? null : (pitchDeg * Math.PI) / 180;
    g.cam.lookAt(x, z, true); g.cam.target.y = cam.ground(x, z);
    g.cam.dist = g.cam.distGoal = d;
    if (yawDeg !== undefined) g.cam.yaw = g.cam.yawGoal = (yawDeg * Math.PI) / 180;
    return [Math.round(x), Math.round(z)];
  };
  // ---------------------------------------------------------------- the yard: 44 x 22 m of open ground, cleared
  const [ax, az] = findYard(g, 44, 22);
  const F = W.flora, cut: number[] = [];
  F.near(ax + 22, az + 11, 30, (i) => { if (F.x[i] >= ax - 3 && F.x[i] <= ax + 47 && F.z[i] >= az - 3 && F.z[i] <= az + 25) cut.push(i); });
  for (const i of cut) F.remove(i);
  // the wild herds keep out of the shots
  for (const c of [...W.creatures]) if (c.faction === 'wild' && Math.hypot(c.x - (ax + 22), c.z - (az + 11)) < 40) W.remove(c), c.dispose();
  // ---------------------------------------------------------------- the squad: ten Bulwarks, ten Snapjacks
  const squad: Creature[] = [];
  for (let i = 0; i < 20; i++) {
    const a = ARCHETYPE[i < 10 ? 'bulwark' : 'snapjack'], x = ax + 3 + (i % 4) * 2.6, z = az + 3 + Math.floor(i / 4) * 3.8;
    const rt = R.addBeast(archetypeGenome(a, 7 + i), x, z, { implants: a.implants });
    if (rt?.c) { rt.c.yaw = Math.PI / 2; squad.push(rt.c); }
  }
  // ---------------------------------------------------------------- the raid: twenty of faction 'rival'
  const raid: Creature[] = [];
  const spp = RAID.filter((id) => BEASTS[id]).map((id, k) => W.reg.add(wildDesign(id, g.region.pal, seed() * 31 + k * 97), 'rival', null, 'hunter', 0));
  for (let i = 0; i < 20; i++) {
    const sp = spp[i % spp.length], x = ax + 41 - (i % 4) * 2.6, z = az + 3 + Math.floor(i / 4) * 3.8;
    const c = W.spawn(sp, 'rival', x, z, false);
    if (c) { c.yaw = -Math.PI / 2; c.mind = 'idle'; raid.push(c); }
  }
  function seed() { return (g as unknown as { opts: { seed: number } }).opts.seed; }
  const mid = () => { let x = 0, z = 0, n = 0; for (const c of [...squad, ...raid]) if (!c.dead) { x += c.x; z += c.z; n++; } return n ? [x / n, z / n] : [ax + 22, az + 11]; };
  look(ax + 22, az + 11, 30, 180);
  const names = (l: Creature[]) => { const m = new Map<string, number>(); for (const c of l) m.set(c.sp.name, (m.get(c.sp.name) ?? 0) + 1); return [...m].map(([k, n]) => `${n} ${k}`).join(', '); };
  log(`COMBAT STAGE yard ${ax},${az} (pod ${pod.x.toFixed(0)},${pod.z.toFixed(0)}); squad ${squad.length}: ${names(squad)}; raid ${raid.length}: ${names(raid)}`);

  // ---------------------------------------------------------------- the fight through the order book
  const fight = () => {
    const T = g as unknown as { troops?: { book: { issue: (k: string, t: unknown[], x: number, z: number) => void; stateOf: (t: unknown) => { squad: number | null }; squads: { id: number; stance: string }[] } } };
    const book = T.troops?.book;
    const mine = allTroops(g as never).filter((t) => t.kind === 'beast' && squad.includes(t.ref));
    if (book) {
      for (const t of mine) book.stateOf(t).squad = 2;
      const [rx, rz] = [ax + 36, az + 11];
      book.issue('amove', mine, rx, rz);
    }
    for (const c of raid) if (!c.dead) c.order = { kind: 'amove', x: ax + 8, z: az + 11 };
    return log(`COMBAT FIGHT the squad (${mine.length} beasts on the roster of ${allTroops(g as never).length}) attack-moves in a ${(g as unknown as { troops?: { book: { formation: string } } }).troops?.book.formation ?? '?'} formation; the raid charges`);
  };
  // ---------------------------------------------------------------- frame cost
  let physMs = 0;
  const pw = Ph.world as unknown as { update: (dt: number) => void };
  const pu = pw.update.bind(Ph.world);
  pw.update = (dt: number) => { const t0 = performance.now(); pu(dt); physMs += performance.now() - t0; };
  const cost = (s = 6) => new Promise<string>((res) => {
    const fr: number[] = [], ph: number[] = [], cs: number[] = []; let last = performance.now(), t0 = last;
    const st0 = C.stats();
    const tick = () => {
      const now = performance.now(); fr.push(now - last); last = now; ph.push(physMs); physMs = 0;
      const s1 = C.stats(); cs.push(s1.combatMs + s1.goreMs + s1.ragMs);
      if (now - t0 < s * 1000) { requestAnimationFrame(tick); return; }
      fr.shift(); ph.shift();
      const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), p95 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? 0;
      const st = C.stats(), alive = [squad.filter((c) => !c.dead).length, raid.filter((c) => !c.dead).length];
      res(log(`COMBAT COST 20v20 over ${fr.length} frames: frame ${mean(fr).toFixed(1)} ms mean, ${p95(fr).toFixed(1)} ms p95 (software GL); per frame combat ${st.combatMs.toFixed(2)} ms, gore ${st.goreMs.toFixed(2)} ms, ragdolls ${st.ragMs.toFixed(2)} ms, physics step ${mean(ph).toFixed(2)} ms; blows ${st.blows - st0.blows}, deaths ${st.deaths - st0.deaths}; live: ${st.ragdolls} ragdolls (${st.ragBodies} bodies), ${st.drops} drops, ${st.decals} decals, ${st.pieces} pieces, ${st.corpses} corpses, ${st.knocks} knocked; standing ${alive[0]} beasts v ${alive[1]} raiders`));
    };
    requestAnimationFrame(tick);
  });
  // ---------------------------------------------------------------- the shots' set pieces
  const inView = (l: Creature[]) => { const [mx, mz] = mid(); return l.filter((c) => !c.dead).sort((a, b) => Math.hypot(a.x - mx, a.z - mz) - Math.hypot(b.x - mx, b.z - mz)); };
  const nearestOf = (c: Creature, l: Creature[]) => l.filter((o) => !o.dead && o !== c).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0] ?? null;
  let victim: Creature | null = null;
  const ragdoll = () => {
    const v = inView(raid)[0]; if (!v) return log('COMBAT RAGDOLL SKIP: no raider standing');
    const a = nearestOf(v, squad) ?? squad[0];
    // in reach for the blow
    if (Math.hypot(a.x - v.x, a.z - v.z) > a.st.reach + a.radius + v.radius) { const d = Math.hypot(v.x - a.x, v.z - a.z) || 1; a.x = v.x - (v.x - a.x) / d * (a.radius + v.radius + 0.2); a.z = v.z - (v.z - a.z) / d * (a.radius + v.radius + 0.2); }
    const dealt = C.combat.attack(a, v, 'ram', { dmg: v.hp / (1 - v.st.armor) + v.maxHp * 0.15 });
    victim = v;
    const r = C.ragdolls?.of(v);
    look(v.x, v.z, 7.5, (Math.atan2(v.x - a.x, v.z - a.z) * 180) / Math.PI + 90, 24, 0.4);
    return log(`COMBAT RAGDOLL a ${a.sp.name} rams a ${v.sp.name} (${v.mass.toFixed(0)} kg) for ${dealt.toFixed(0)}: dead ${v.dead}, ragdoll ${r ? `${Object.keys(r.rd?.parts ?? {}).length} bodies` : 'none'}`);
  };
  const ragCheck = () => { const v = victim, r = v ? C.ragdolls?.of(v) : null; if (!v || !r) return 'no ragdoll'; look(v.x, v.z, 7.5, undefined, 24, 0.3); return log(`COMBAT RAGDOLL now: ${r.settled ? 'settled (pose kept)' : `${Object.keys(r.rd?.parts ?? {}).length} live bodies`}, body at ${v.x.toFixed(1)},${v.z.toFixed(1)}`); };
  let limbAt: THREE.Vector3 | null = null;
  const sever = () => {
    const v = inView(raid).find((c) => c !== victim) ?? null; if (!v) return log('COMBAT SEVER SKIP: no raider standing');
    const a = nearestOf(v, squad) ?? squad[0];
    const d = new THREE.Vector3(v.x - a.x, 0, v.z - a.z).normalize();
    // gored first (the blood on the ground and on its hide), then the leg goes
    for (let k = 0; k < 3; k++) C.gore.hit(v, d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (k - 1) * 0.5), v.maxHp * 0.25);
    const n0 = C.gore.pieces.length, ok = C.gore.sever(v, d, 'any');
    const lp = C.gore.pieces[C.gore.pieces.length - 1];
    limbAt = ok && lp && C.gore.pieces.length > n0 ? (lp.body?.pos.clone() ?? lp.p.mesh.position.clone()) : null;
    v.stunT = 3; v.order = null; v.mind = 'idle';
    look(v.x, v.z, 6.5, (Math.atan2(d.x, d.z) * 180) / Math.PI + 60, 30, 0.2);
    return log(`COMBAT SEVER ${v.sp.name}: ${ok ? `a ${lp?.limb ? 'limb' : 'piece'} cut off its own mesh (${lp?.p.mesh.geometry.index?.count ?? lp?.p.mesh.geometry.getAttribute('position').count} indices, ${lp?.p.mass.toFixed(1)} kg)` : 'nothing to cut'}; decals ${C.gore.decals.count}, drops ${C.gore.spray.live}`);
  };
  const lookLimb = () => {
    const lp = C.gore.pieces.filter((p) => p.limb).pop(); if (!lp) return 'no limb';
    const p = lp.body?.pos ?? lp.p.mesh.position; limbAt = p.clone();
    const v = lp.c;
    const cx = v ? (p.x + v.x) / 2 : p.x, cz = v ? (p.z + v.z) / 2 : p.z;
    look(cx, cz, 6.5, undefined, 34, 0.1);
    return log(`COMBAT LIMB lies at ${p.x.toFixed(1)},${p.z.toFixed(1)} (${v ? Math.hypot(p.x - v.x, p.z - v.z).toFixed(1) + ' m from the body' : ''}); decals ${C.gore.decals.count}`);
  };
  // ---------------------------------------------------------------- the corpse at the claw
  let corpseC: Creature | null = null;
  const corpse = () => {
    const arm = col.arms.find((a) => a.kind === 'manipulator'); if (!arm) return log('COMBAT CORPSE FAIL: no manipulator arm');
    let at: [number, number] | null = null;
    for (let k = 0; k < 200 && !at; k++) {
      const a = (k / 24) * Math.PI * 2, r = 3.6 + (k % 6) * 0.4, x = pod.x + Math.sin(a) * r, z = pod.z + Math.cos(a) * r;
      if (arm.inReach(x, z) && !g.region.isSolid(x, z) && !g.region.isWater(x, z) && col.salvage.sourceAt(x, z) && typeof col.salvage.sourceAt(x, z) === 'string') at = [x, z];
    }
    if (!at) return log('COMBAT CORPSE FAIL: no open ground in the claw\'s reach');
    const c = W.spawn(spp[0], 'rival', at[0], at[1], false); if (!c) return log('COMBAT CORPSE FAIL: spawn');
    const a = squad.find((s) => !s.dead) ?? null;
    W.damage(c, c.hp / (1 - c.st.armor) + 1, a);
    corpseC = c;
    look(c.x, c.z, 8, undefined, 32, 0.4);
    return log(`COMBAT CORPSE a ${c.sp.name} (${c.mass.toFixed(0)} kg) killed in the claw's reach at ${c.x.toFixed(1)},${c.z.toFixed(1)}: kept ${C.corpses.has(c)}`);
  };
  const butcher = () => {
    const c = corpseC, arm = col.arms.find((a) => a.kind === 'manipulator'); if (!c || !arm) return 'no corpse';
    const k = C.corpses.of(c); if (!k) return log('COMBAT CORPSE FAIL: not kept');
    const ch = C.gore.chestOf(c, new THREE.Vector3());
    const why = col.salvage.mineAt(arm, ch.x, ch.z) || (arm.inReach(c.x, c.z) ? col.salvage.mineAt(arm, c.x, c.z) : 'out of reach');
    look(c.x, c.z, 8.5, undefined, 34, 0.4);
    return log(`COMBAT CORPSE butcher: ${why || `the claw works the ${C.corpses.provider(ch.x, ch.z)?.name ?? '?'}`} (yields ${JSON.stringify(k.yields)})`);
  };
  const stock = () => { const k = corpseC ? C.corpses.of(corpseC) : null, s = col.stock as unknown as { count(id: string): number }; return log(`COMBAT CORPSE now: stage ${k?.stage ?? 'gone (butchered)'}, got ${JSON.stringify(k?.got ?? null)}; stores meat ${s.count('meat')}, hide ${s.count('hide')}, bone ${s.count('bone')}, tissue ${s.count('tissue_sample')}`); };
  // ---------------------------------------------------------------- gore off
  const goreOff = () => {
    setSettings({ gore: 'off' });
    const v = inView(raid)[0] ?? inView(squad)[0]; if (!v) return log('COMBAT GORE OFF: nobody standing');
    const a = nearestOf(v, v.faction === 'rival' ? squad : raid) ?? v;
    C.combat.attack(a, v, 'horn', { dmg: v.hp / (1 - v.st.armor) + v.maxHp * 0.6 });
    if (!v.dead) W.damage(v, 1e4, a);
    look(v.x, v.z, 9, undefined, 30, 0.3);
    return log(`COMBAT GORE OFF settings.gore=off: ${v.sp.name} killed with overkill; live drops ${C.gore.spray.live}, decals ${C.gore.decals.count}, pieces ${C.gore.pieces.length}, ragdoll ${C.ragdolls?.of(v) ? 'yes' : 'no'}`);
  };
  Object.assign(Q, {
    g, C, squad, raid, fight, cost, ragdoll, ragCheck, sever, lookLimb, corpse, butcher, stock, goreOff, look,
    goreOn: () => { setSettings({ gore: 'on' }); return 'on'; },
    lookFight: () => { const [x, z] = mid(); return look(x, z, 15, 200, 40, 0); },
    hold: (on = true) => { g.paused = on; return on; },
    stats: () => C.stats(),
    ready: true,
  });
  log('COMBAT READY');
}
