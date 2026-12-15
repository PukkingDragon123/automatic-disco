// ?test=combat: the beast squads and the gore in the real game (story off). Once Rapier is up the route clears a
// yard beside the pod and stages TWENTY FIGHTER BEASTS (ten Bulwarks, ten Snapjacks: tame ranch beasts with the guard
// and scout jobs, so they are the troops roster) against a RIVAL RAID of twenty (Reednecks, Ribbon Striders,
// Gallownecks, Scalebacks of faction 'rival'), and logs "COMBAT ..." lines. The sim is paused between steps and
// stepped synchronously (engine.step without drawing), so a shot shows exactly the moment asked for however slow the
// renderer is. window.__cq drives the shots from {eval} steps:
//   __cq.ready             staged
//   __cq.fight(s)          the squad (squad BRAVO, aggressive) is given an attack-move into the raid through the order
//                          book (troops: formation, orders), the raid charges the squad; s sim seconds run
//   __cq.cost(n)           n sim frames of the 20 v 20 melee timed (the whole game's update, and in it the combat,
//                          gore, ragdoll and physics shares) ("COMBAT COST 20v20 ..."); renderCost() a few drawn frames
//   __cq.lookFight()       the camera over the thick of the fight, the squad selected (the RTS pips and rings)
//   __cq.ragdoll() / ragCheck()   a raider taken aside takes a killing ram from a Bulwark: mid-fall, then lying still
//   await __cq.sever()     a raider is gored, then loses a leg (cut from its own mesh); lookAt the limb and the blood
//   await __cq.crater()    a chunk torn out of a raider's trunk;  await __cq.goreReduced()  the reduced-gore kill
//   __cq.corpse() / butcher() / stock()   a raider killed in the pod's claw reach; the claw butchers it
//   __cq.goreOff()         settings.gore 'off': the blood goes, a killing blow leaves none (the ragdoll still falls)
//   __cq.step(s)           run s sim seconds;  __cq.stats()  the live counts
// Params: &seed=11 &hud (keep the HUD in the shots)
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import type { Colony } from '../colony/colony';
import { whenPhysics, type Physics } from '../physics/system';
import { G } from '../physics/world';
import { ranchOf } from '../beasts/ranch';
import { ARCHETYPE, archetypeGenome } from '../beasts/archetypes';
import { findYard } from '../beasts/qa.game';
import { wildDesign } from '../life/design';
import { BEASTS } from '../life/bestiary';
import { allTroops, type Troop } from '../troops/units';
import { setSettings } from '../settings';
import type { CombatApi } from './system';

const RAID = ['reedneck', 'ribbon', 'gallowneck', 'scaleback'];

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
  // a clean frame: the 3D view, the float texts, the RTS layer and the caption (&hud keeps all)
  if (!P.has('hud')) {
    const st = document.createElement('style');
    st.textContent = 'body > :not(canvas#view):not(.k7-fx-world):not(.k7-float):not(.trp-ov):not(.cq-keep) { visibility: hidden !important; }';
    document.head.append(st);
  }
  void whenPhysics(g).then((Ph) => stage(engine, g, Ph, Q, log, seed)).catch((e) => log(`COMBAT FAIL ${e}`));
}

function stage(engine: Engine, g: Game, Ph: Physics, Q: Record<string, unknown>, log: (s: string) => string, seed: number) {
  const C = (g as unknown as { combat: CombatApi }).combat, R = ranchOf(g)!, W = g.world, col = g.colony as Colony, pod = col.pod;
  g.vision.revealAll = true; g.vision.update(0, true);
  // ---------------------------------------------------------------- the sim, stepped
  g.paused = true;
  const step = (s: number, dt = 1 / 30) => { g.paused = false; try { for (let t = 0; t < s - 1e-9; t += dt) engine.step(dt, false); } finally { g.paused = true; } return W.time.toFixed(1); };
  // ---------------------------------------------------------------- the caption and the camera
  const cap = document.createElement('div'); cap.className = 'cq-keep k7-t16';
  Object.assign(cap.style, { position: 'fixed', left: '16px', top: '14px', zIndex: '9200', padding: '6px 10px', background: 'rgba(12,13,10,.86)', boxShadow: 'inset 0 0 0 1px #4a4a3a, 0 0 0 2px #08090c', color: '#e8dcc0', whiteSpace: 'pre', lineHeight: '18px' });
  document.body.append(cap);
  const say = (s: string) => { cap.textContent = s; };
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
    step(1 / 30);
    return [Math.round(x), Math.round(z)];
  };
  // ---------------------------------------------------------------- the yard: 44 x 22 m of open ground, cleared
  const [ax, az] = findYard(g, 44, 22);
  const F = W.flora, cut: number[] = [];
  F.near(ax + 22, az + 11, 30, (i) => { if (F.x[i] >= ax - 3 && F.x[i] <= ax + 47 && F.z[i] >= az - 3 && F.z[i] <= az + 25) cut.push(i); });
  for (const i of cut) F.remove(i);
  for (const c of [...W.creatures]) if (c.faction === 'wild' && Math.hypot(c.x - (ax + 22), c.z - (az + 11)) < 45) { W.remove(c); c.dispose(); }
  // ---------------------------------------------------------------- the squad: ten Bulwarks, ten Snapjacks
  const squad: Creature[] = [];
  for (let i = 0; i < 20; i++) {
    const a = ARCHETYPE[i < 10 ? 'bulwark' : 'snapjack'], x = ax + 3 + (i % 4) * 2.6, z = az + 3 + Math.floor(i / 4) * 3.8;
    const rt = R.addBeast(archetypeGenome(a, 7 + i), x, z, { implants: a.implants });
    if (rt?.c) { rt.c.yaw = Math.PI / 2; squad.push(rt.c); }
  }
  // ---------------------------------------------------------------- the raid: twenty of faction 'rival'
  const raid: Creature[] = [];
  const spp = RAID.filter((id) => BEASTS[id]).map((id, k) => W.reg.add(wildDesign(id, g.region.pal, seed * 31 + k * 97), 'rival', null, 'hunter', 0));
  for (let i = 0; i < 20; i++) {
    const sp = spp[i % spp.length], x = ax + 41 - (i % 4) * 2.6, z = az + 3 + Math.floor(i / 4) * 3.8;
    const c = W.spawn(sp, 'rival', x, z, false);
    if (c) { c.yaw = -Math.PI / 2; c.mind = 'idle'; raid.push(c); }
  }
  const kg = (l: Creature[]) => `${Math.round(Math.min(...l.map((c) => c.mass)))}-${Math.round(Math.max(...l.map((c) => c.mass)))} kg`;
  const names = (l: Creature[]) => { const m = new Map<string, number>(); for (const c of l) m.set(c.sp.name, (m.get(c.sp.name) ?? 0) + 1); return [...m].map(([k, n]) => `${n} ${k}`).join(', '); };
  const mid = () => { let x = 0, z = 0, n = 0; for (const c of [...squad, ...raid]) if (!c.dead && Math.abs(c.x - (ax + 22)) < 30) { x += c.x; z += c.z; n++; } return n ? [x / n, z / n] : [ax + 22, az + 11]; };
  look(ax + 22, az + 11, 30, 180, 50);
  log(`COMBAT STAGE yard ${ax},${az} (pod ${pod.x.toFixed(0)},${pod.z.toFixed(0)}); squad ${squad.length}: ${names(squad)} (${kg(squad)}); raid ${raid.length}: ${names(raid)} (${kg(raid)})`);

  // ---------------------------------------------------------------- the fight through the order book
  type Book = { issue: (k: string, t: Troop[], x: number, z: number) => void; stateOf: (t: Troop) => { squad: number | null }; formation: string };
  const T = () => (g as unknown as { troops?: { book: Book; rts: { select: (l: Troop[]) => void } } }).troops;
  const mine = () => allTroops(g as never).filter((t) => t.kind === 'beast' && squad.includes(t.ref));
  const fight = (s = 9) => {
    const tr = T(), m = mine(), n0 = allTroops(g as never).length;
    if (tr) { for (const t of m) tr.book.stateOf(t).squad = 2; tr.book.issue('amove', m, ax + 36, az + 11); }
    for (const c of raid) if (!c.dead) c.order = { kind: 'amove', x: ax + 8, z: az + 11 };
    step(s);
    const st = C.stats();
    return log(`COMBAT FIGHT the squad (${m.length} beasts on the troops roster of ${n0}) attack-moves in ${tr?.book.formation ?? '?'} formation, the raid charges; after ${s} s: ${st.blows} blows, ${st.deaths} dead, ${st.knocks} knocked back, ${st.drops} drops in the air, ${st.decals} blood decals`);
  };
  // ---------------------------------------------------------------- frame cost
  let physMs = 0;
  const pw = Ph.world as unknown as { update: (dt: number) => void };
  const pu = pw.update.bind(Ph.world);
  pw.update = (dt: number) => { const t0 = performance.now(); pu(dt); physMs += performance.now() - t0; };
  const comb = C.combat as unknown as { update: (dt: number) => void }, gor = C.gore as unknown as { update: (dt: number) => void };
  const cu = comb.update.bind(C.combat), gu = gor.update.bind(C.gore);
  let cMs = 0, gMs = 0;
  comb.update = (dt) => { const t0 = performance.now(); cu(dt); cMs += performance.now() - t0; };
  gor.update = (dt) => { const t0 = performance.now(); gu(dt); gMs += performance.now() - t0; };
  const cost = (n = 150) => {
    const fr: number[] = [], ph: number[] = [], cm: number[] = [], gm: number[] = [];
    const s0 = C.stats();
    g.paused = false;
    try {
      for (let i = 0; i < n; i++) {
        physMs = 0; cMs = 0; gMs = 0;
        const t0 = performance.now(); engine.step(1 / 30, false); fr.push(performance.now() - t0);
        ph.push(physMs); cm.push(cMs); gm.push(gMs);
      }
    } finally { g.paused = true; }
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), p95 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? 0;
    const st = C.stats(), alive = [squad.filter((c) => !c.dead).length, raid.filter((c) => !c.dead).length];
    return log(`COMBAT COST 20v20 over ${n} sim frames (the whole game update, no drawing): ${mean(fr).toFixed(1)} ms mean, ${p95(fr).toFixed(1)} ms p95; in it combat ${mean(cm).toFixed(2)} ms, gore ${mean(gm).toFixed(2)} ms, ragdolls ${st.ragMs.toFixed(2)} ms, physics ${mean(ph).toFixed(2)} ms; ${st.blows - s0.blows} blows, ${st.deaths - s0.deaths} deaths in it; live: ${st.ragdolls} ragdolls (${st.ragBodies} bodies), ${st.drops} drops, ${st.decals} decals, ${st.pieces} pieces, ${st.corpses} corpses, ${st.knocks} knocked; standing ${alive[0]} beasts v ${alive[1]} raiders; ${W.creatures.length} creatures in the world`);
  };
  const renderCost = () => new Promise<string>((res) => {
    const ts: number[] = []; let last = 0;
    const f = (now: number) => { if (last) ts.push(now - last); last = now; if (ts.length < 2) requestAnimationFrame(f); else res(log(`COMBAT COST drawn frames (software GL, this machine): ${ts.map((x) => x.toFixed(0)).join(', ')} ms`)); };
    requestAnimationFrame(f);
  });
  // ---------------------------------------------------------------- the set pieces, taken aside from the melee
  const nearestOf = (c: Creature, l: Creature[]) => l.filter((o) => !o.dead && o !== c).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0] ?? null;
  const taken = new Set<Creature>();
  const pick = (l: Creature[], prefer = '') => l.filter((c) => !c.dead && !taken.has(c)).sort((a, b) => (+(b.sp.name === prefer) - +(a.sp.name === prefer)) || b.hp - a.hp)[0] ?? null;
  /** a fresh raider of that kind at (x, z) (a set piece the melee has not marked) */
  const fresh = (name: string, x: number, z: number) => { const sp = spp.find((q) => q.name === name) ?? spp[0]; const c = W.spawn(sp, 'rival', x, z, false); if (c) { c.mind = 'idle'; raid.push(c); } return c; };
  /** QA: bodies stretched past their size (a bone far from the body) and anything within 3 m of the lens */
  const odd = () => {
    const cp = g.cam.cam.position, out: string[] = [], w = new THREE.Vector3();
    for (const c of W.creatures) {
      const lim = (c.anim.rig.length + c.sp.pheno.height) * c.mesh.scale.x * 1.5 + 1;
      let far = 0, near = Infinity;
      for (const b of c.anim.bones) { b.getWorldPosition(w); far = Math.max(far, Math.hypot(w.x - c.x, w.y - c.y, w.z - c.z)); near = Math.min(near, w.distanceTo(cp)); }
      if (far > lim || near < 3) out.push(`${c.sp.name}${c.dead ? ' (dead' + (C.ragdolls?.of(c) ? ', ragdoll' : '') + ')' : ''} at ${c.x.toFixed(1)},${c.z.toFixed(1)}: bones reach ${far.toFixed(1)} m (limit ${lim.toFixed(1)}), ${near.toFixed(1)} m from the lens`);
    }
    for (const lp of C.gore.pieces) { const q = lp.body?.pos ?? lp.p.mesh.position; if (q.distanceTo(cp) < 3) out.push(`a gore piece ${q.distanceTo(cp).toFixed(1)} m from the lens`); }
    return log(`COMBAT ODD ${out.length ? out.join('; ') : 'none'} (torn ragdolls ${C.ragdolls?.stats.torn ?? 0})`);
  };
  /** v (and its attacker a) stood at (x, z), a facing v from the -x side */
  const aside = (v: Creature, a: Creature | null, x: number, z: number) => {
    taken.add(v);
    const hold = (c: Creature, cx: number, cz: number, yaw: number) => { c.x = cx; c.z = cz; c.y = W.surfaceY(cx, cz); c.yaw = yaw; c.order = { kind: 'hold', x: cx, z: cz }; c.mind = 'idle'; c.target = 0; c.path = null; c.vx = c.vz = 0; c.stunT = 2; c.mesh.position.set(cx, c.y, cz); };
    hold(v, x, z, -Math.PI / 2);
    if (a) { taken.add(a); const d = a.radius + v.radius + 0.25; hold(a, x - d, z, Math.PI / 2); const rt = R.of(a); if (rt) R.setAct(rt, 'led'); }
  };
  /** QA: is the neck still joined to the trunk in the skinned mesh? the nearest neck vertex to a body vertex (m) */
  const neckGap = (c: Creature) => {
    const rig = c.anim.rig, nb = rig.neck.length ? rig.neck[0] : rig.head; if (nb < 0) return 'no neck';
    const sub = new Set<number>(), kids = (i: number) => { sub.add(i); rig.bones.forEach((b, j) => { if (b.parent === i) kids(j); }); }; kids(nb);
    const sm = c.mesh as unknown as THREE.SkinnedMesh, geo = c.sp.model.geo;
    const si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight'); if (!si || !sw) return 'no skin';
    sm.updateMatrixWorld(true); sm.skeleton?.update();
    const A: THREE.Vector3[] = [], B: THREE.Vector3[] = [], g0 = sm.geometry; sm.geometry = geo;
    try {
      for (let i = 0; i < si.count; i++) {
        let w = 0; for (let k = 0; k < 4; k++) if (sub.has(si.getComponent(i, k))) w += sw.getComponent(i, k);
        if (w > 0.95 || w < 0.05) (w > 0.95 ? A : B).push(sm.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(sm.matrixWorld));
      }
    } finally { sm.geometry = g0; }
    let gap = Infinity; const sa = Math.max(1, Math.floor(A.length / 300)), sb = Math.max(1, Math.floor(B.length / 1500));
    for (let i = 0; i < A.length; i += sa) for (let j = 0; j < B.length; j += sb) gap = Math.min(gap, A[i].distanceTo(B[j]));
    const wp = (i: number) => c.anim.bones[i].getWorldPosition(new THREE.Vector3());
    const chain: number[] = []; for (let i = nb; i >= 0 && chain.length < 12; i = rig.bones[i].parent) chain.push(i);
    return `neck bone ${nb} chain to the top ${chain.join('<')} (root ${rig.root}, spine ${rig.spine.join(',')}); neck verts ${A.length}, body verts ${B.length}, gap ${gap.toFixed(2)} m; neck bone ${wp(nb).distanceTo(wp(rig.spine[rig.spine.length - 1] ?? rig.root)).toFixed(2)} m from the chest bone, mesh scale ${c.mesh.scale.x.toFixed(2)}, far LOD ${sm.geometry !== geo}`;
  };
  let victim: Creature | null = null;
  const ragdoll = () => {
    const sx = ax + 8, sz = az + 21;
    const v = fresh('Gallowneck', sx, sz); if (!v) return log('COMBAT RAGDOLL SKIP: no spawn');
    const a = squad.find((c) => !c.dead && !taken.has(c) && R.of(c)?.b.jobs[0] === 'guard') ?? nearestOf(v, squad);
    aside(v, a, sx, sz);
    look(sx + 1.5, sz, 13, 180, 30, 1.2);
    log(`COMBAT NECK before: ${neckGap(v)}`);
    const dealt = C.combat.attack(a!, v, 'ram', { dmg: v.hp / (1 - v.st.armor) + v.maxHp * 0.2 });
    victim = v;
    const r = C.ragdolls?.of(v);
    step(0.3);
    log(`COMBAT NECK mid-fall: ${neckGap(v)}`);
    say(`A ${a!.sp.name.toUpperCase()} RAMS A RIVAL ${v.sp.name.toUpperCase()}: RAGDOLL MID-FALL`);
    return log(`COMBAT RAGDOLL a ${a!.sp.name} (${a!.mass.toFixed(0)} kg) rams a ${v.sp.name} (${v.mass.toFixed(0)} kg) for ${dealt.toFixed(0)}: dead ${v.dead}, ragdoll ${r ? `${Object.keys(r.rd?.parts ?? {}).length} bodies` : `none (${C.ragdolls ? C.ragdolls.why : 'no physics'})`}`);
  };
  /** the same blow on a second fresh Gallowneck with its neck welded to the chest (QA comparison) */
  const ragdollFixed = () => {
    const sx = ax + 30, sz = az + 21;
    const v = fresh('Gallowneck', sx, sz); if (!v) return log('COMBAT RAGDOLL2 SKIP');
    const a = squad.find((c) => !c.dead && !taken.has(c)) ?? nearestOf(v, squad);
    aside(v, a, sx, sz);
    look(sx + 1.5, sz, 13, 180, 30, 1.2);
    if (C.ragdolls) C.ragdolls.neckFixed = true;
    C.combat.attack(a!, v, 'ram', { dmg: v.hp / (1 - v.st.armor) + v.maxHp * 0.2 });
    if (C.ragdolls) C.ragdolls.neckFixed = false;
    step(0.3);
    say('THE SAME RAM, THE NECK WELDED TO THE CHEST (QA COMPARISON)');
    return log(`COMBAT NECK welded, mid-fall: ${neckGap(v)}`);
  };
  const ragCheck = (s = 3) => {
    step(s);
    const v = victim, r = v ? C.ragdolls?.of(v) : null; if (!v || !r) return log('COMBAT RAGDOLL CHECK: none');
    look(v.x, v.z, 10, 180, 38, 0.4);
    log(`COMBAT NECK at rest: ${neckGap(v)}`);
    say('THE RAGDOLL AT REST: THE POSE IT FELL IN IS KEPT');
    return log(`COMBAT RAGDOLL after ${s} s: ${r.settled ? 'settled, pose kept' : `${Object.keys(r.rd?.parts ?? {}).length} live bodies`}; the body lies at ${v.x.toFixed(1)},${v.z.toFixed(1)}, corpse kept ${C.corpses.has(v)}`);
  };
  const sever = async () => {
    const sx = ax + 36, sz = az + 21;
    const v = fresh('Gallowneck', sx, sz); if (!v) return log('COMBAT SEVER SKIP: no spawn');
    aside(v, null, sx, sz);
    // a fresh body wears a one-triangle stand-in until its .glb lands (life/anatomy/real): nothing to cut from that yet
    const tris = () => v.mesh.geometry.index?.count ?? 0;
    for (let i = 0; i < 160 && tris() <= 3; i++) await new Promise((r) => setTimeout(r, 125));
    step(1 / 30);
    const d = new THREE.Vector3(1, 0, 0.3).normalize();
    // gored first (blood on the ground and on its hide), then a leg goes
    for (let k = 0; k < 2; k++) { C.gore.hit(v, d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (k - 0.5) * 0.6), v.maxHp * 0.2); step(0.25); }
    const n0 = C.gore.pieces.length, ok = C.gore.sever(v, d, 'leg');
    const lp = C.gore.pieces.length > n0 ? C.gore.pieces[C.gore.pieces.length - 1] : null;
    v.stunT = 4;
    step(1.6);
    const p = lp ? (lp.body?.pos ?? lp.p.mesh.position) : null;
    const cx = p ? (p.x + v.x) / 2 : v.x, cz = p ? (p.z + v.z) / 2 : v.z;
    // the camera side-on to the line from the body to the limb, on the side nearer the usual view
    const ux = p ? p.x - v.x : 1, uz = p ? p.z - v.z : 0, y1 = Math.atan2(-uz, ux), y2 = y1 + Math.PI, pref = (200 * Math.PI) / 180;
    const dy = (y: number) => Math.abs(Math.atan2(Math.sin(y - pref), Math.cos(y - pref)));
    // ...and with nothing (a building, a trunk, a rise) between the lens and the body: else the other side, or higher
    const dist = Math.max(9, Math.hypot(ux, uz) * 1.5 + 5);
    const seen = (y: number, pd: number) => {
      const pr = (pd * Math.PI) / 180, o = { x: cx, y: W.surfaceY(cx, cz) + 1.2, z: cz }, dv = { x: Math.sin(y) * Math.cos(pr), y: Math.sin(pr), z: Math.cos(y) * Math.cos(pr) };
      return !Ph.world.raycast(o, dv, dist, { only: G.TERRAIN | G.STATIC | G.TRUNK });
    };
    const order = dy(y1) < dy(y2) ? [y1, y2] : [y2, y1];
    let yy = order[0], pd = 36;
    const fit = [[order[0], 36], [order[1], 36], [order[0], 55], [order[1], 55]].find(([y, q]) => seen(y, q));
    if (fit) { yy = fit[0]; pd = fit[1]; } else pd = 62;
    look(cx, cz, dist, (yy * 180) / Math.PI, pd, 0.8);
    say(`A RIVAL ${v.sp.name.toUpperCase()} LOSES A LIMB: CUT FROM ITS OWN MESH, THE STUMP PUMPING`);
    return log(`COMBAT SEVER ${v.sp.name}: ${ok && lp ? `a ${lp.limb ? 'limb' : 'piece'} cut off its own mesh (${(lp.p.mesh.geometry.index?.count ?? 0) / 3} triangles, ${lp.p.mass.toFixed(1)} kg, ${lp.body ? 'a physics body' : 'no body'}), lying ${p ? Math.hypot(p.x - v.x, p.z - v.z).toFixed(1) : '?'} m from it` : 'nothing to cut'}; decals ${C.gore.decals.count}, drops in the air ${C.gore.spray.live}`);
  };
  // ---------------------------------------------------------------- the corpse at the claw
  let corpseC: Creature | null = null;
  const arm = () => col.arms.find((a) => a.kind === 'manipulator') ?? null;
  const corpse = () => {
    const A = arm(); if (!A) return log('COMBAT CORPSE FAIL: no manipulator arm');
    let at: [number, number] | null = null;
    for (let k = 0; k < 240 && !at; k++) {
      const a = (k / 24) * Math.PI * 2, r = [5.5, 6, 5, 6.5, 4.5][Math.floor(k / 24) % 5], x = pod.x + Math.sin(a) * r, z = pod.z + Math.cos(a) * r;
      if (!A.inReach(x, z) || g.region.isSolid(x, z) || g.region.isWater(x, z)) continue;
      const s = col.salvage.sourceAt(x, z); if (typeof s === 'string') at = [x, z];
    }
    if (!at) return log('COMBAT CORPSE FAIL: no open ground in the claw\'s reach');
    const cl: number[] = []; F.near(at[0], at[1], 5, (i) => { cl.push(i); }); for (const i of cl) F.remove(i);
    const c = W.spawn(spp.find((q) => q.name === 'Gallowneck') ?? spp[0], 'rival', at[0], at[1], false); if (!c) return log('COMBAT CORPSE FAIL: spawn');
    step(1 / 30);
    const a = squad.find((s) => !s.dead) ?? null;
    W.damage(c, c.hp / (1 - c.st.armor) + 1, a);
    corpseC = c;
    step(3);
    look(c.x, c.z, 8, 160, 48, 0.4);
    return log(`COMBAT CORPSE a ${c.sp.name} (${c.mass.toFixed(0)} kg) killed in the claw's reach at ${c.x.toFixed(1)},${c.z.toFixed(1)}: kept ${C.corpses.has(c)}, yields ${JSON.stringify(C.corpses.of(c)?.yields ?? null)}`);
  };
  const butcher = (s = 12) => {
    const c = corpseC, A = arm(); if (!c || !A) return 'no corpse';
    const ch = C.gore.chestOf(c, new THREE.Vector3());
    const why = col.salvage.mineAt(A, ch.x, ch.z) || col.salvage.mineAt(A, c.x, c.z);
    step(s);
    look(c.x, c.z, 7.5, 160, 46, 0.4);
    const k = C.corpses.of(c);
    say(`THE POD'S CLAW BUTCHERS A ${c.sp.name.toUpperCase()} CARCASS: ${k ? k.stage.toUpperCase() : 'DONE'}`);
    return log(`COMBAT CORPSE butcher (${s} s): ${why || 'the claw works it'}; ${stock()}`);
  };
  const stock = () => { const k = corpseC ? C.corpses.of(corpseC) : null, s = col.stock as unknown as { count(id: string): number }; return `stage ${k?.stage ?? 'gone (butchered to the bone)'}, taken ${JSON.stringify(k?.got ?? null)}; in the stores meat ${s.count('meat')}, hide ${s.count('hide')}, bone ${s.count('bone')}, tissue samples ${s.count('tissue_sample')}`; };
  // ---------------------------------------------------------------- gore off
  const goreOff = () => {
    setSettings({ gore: 'off' });
    const sx = ax + 22, sz = az + 21;
    const v = fresh('Gallowneck', sx, sz); if (!v) return log('COMBAT GORE OFF: no spawn');
    const a = squad.find((c) => !c.dead && !taken.has(c)) ?? nearestOf(v, squad);
    aside(v, a, sx, sz);
    look(sx + 0.5, sz, 12, 200, 40, 0.5);
    C.combat.attack(a!, v, 'horn', { dmg: v.hp / (1 - v.st.armor) + v.maxHp * 0.8 });
    if (!v.dead) W.damage(v, 1e4, a);
    step(0.35);
    say('SETTINGS · GORE: OFF  (THE SAME KILLING BLOW: NO BLOOD, NO WOUNDS, NO SEVERING)');
    return log(`COMBAT GORE OFF settings.gore=off: a ${v.sp.name} killed with overkill; drops ${C.gore.spray.live}, blood decals ${C.gore.decals.count}, wounds shown ${C.gore.skinOf(v, false)?.U.uWound.value.filter((w) => w.w > 0).length ?? 0}, severed ${v.severed.length}, ragdoll ${C.ragdolls?.of(v) ? 'yes' : 'no'}`);
  };
  // ---------------------------------------------------------------- gore reduced: specks and small dry stains only
  const goreReduced = async () => {
    setSettings({ gore: 'reduced' });
    const sx = ax + 26, sz = az + 25;
    const v = fresh('Gallowneck', sx, sz); if (!v) return log('COMBAT GORE REDUCED: no spawn');
    for (let i = 0; i < 160 && (v.mesh.geometry.index?.count ?? 0) <= 3; i++) await new Promise((r) => setTimeout(r, 125));
    const a = squad.find((c) => !c.dead && !taken.has(c)) ?? nearestOf(v, squad);
    aside(v, a, sx, sz);
    const d0 = C.gore.decals.count, g0 = C.gore.stats.gibs, p0 = C.gore.pieces.length;
    C.combat.attack(a!, v, 'horn', { dmg: v.hp / (1 - v.st.armor) + v.maxHp * 0.8 });
    if (!v.dead) W.damage(v, 1e4, a);
    step(2.6);
    look(sx + 0.5, sz, 10, 200, 40, 0.5);
    say('SETTINGS · GORE: REDUCED  (A FEW DARK SPECKS AND A SMALL DRY STAIN: NO WOUNDS, NO CRATERS, NO SEVERING)');
    const r = log(`COMBAT GORE REDUCED: a ${v.sp.name} killed with overkill; drops ${C.gore.spray.live}, new decals ${C.gore.decals.count - d0}, wounds shown ${C.gore.skinOf(v, false)?.U.uWound.value.filter((w) => w.w > 0).length ?? 0}, severed ${v.severed.length}, chunks torn ${C.gore.stats.gibs - g0}, pieces ${C.gore.pieces.length - p0}`);
    setSettings({ gore: 'on' });
    return r;
  };
  // ---------------------------------------------------------------- a crater: a chunk torn out of the trunk
  const crater = async () => {
    setSettings({ gore: 'on' });
    const sx = ax + 30, sz = az + 17;
    const v = fresh('Gallowneck', sx, sz); if (!v) return log('COMBAT CRATER: no spawn');
    for (let i = 0; i < 160 && (v.mesh.geometry.index?.count ?? 0) <= 3; i++) await new Promise((r) => setTimeout(r, 125));
    aside(v, null, sx, sz);
    step(1 / 30);
    const d = new THREE.Vector3(1, 0, 0.2).normalize(), h = v.sp.pheno.height * v.growth;
    const ok = C.gore.tear(v, new THREE.Vector3(v.x - d.x * v.radius * 0.5, v.y + v.air + h * 0.55, v.z - d.z * v.radius * 0.5), d, 0.16);
    v.stunT = 4;
    step(1.2);
    look(v.x, v.z, 6, 250, 24, 0.9);
    say('A HEAVY BLOW TEARS A CHUNK OUT: THE CRATER IN THE HIDE, THE CHUNK ON THE GROUND');
    return log(`COMBAT CRATER ${v.sp.name}: ${ok ? `a chunk torn out (${C.gore.stats.gibs} torn so far), the body ${v.dead ? 'dead' : 'alive'}` : 'nothing torn'}; decals ${C.gore.decals.count}`);
  };
  Object.assign(Q, {
    g, C, squad, raid, step, fight, odd, ragdollFixed, cost, renderCost, ragdoll, ragCheck, sever, corpse, butcher, goreOff, goreReduced, crater, look, say,
    stock: () => log(`COMBAT CORPSE now: ${stock()}`),
    goreOn: () => { setSettings({ gore: 'on' }); return 'on'; },
    lookFight: () => {
      const [x, z] = mid(); const tr = T(); tr?.rts.select(mine());
      say('BEAST SQUAD BRAVO (20 FIGHTER BEASTS, ATTACK-MOVE, LINE) v A 20-STRONG RIVAL RAID · GORE: ON');
      return look(x, z, 19, 200, 48, 0);
    },
    stats: () => C.stats(),
    ready: true,
  });
  log('COMBAT READY');
}
