// ?test=beasts&game: the bio loop in the real game (game.ts, story off), under the game's own sun, sky and grade.
//   &scene=arch      the ten archetypes beside the pod at the RTS camera's working distance (&close: a close-up)
//   &scene=ranch     the ranch yard: a Pen, a Breeding Pen and a lab room, furnished, with tame beasts living in them;
//                    then __bq.rig() the Splice Rig (a Mossback x Gapejaw pairing, two vials loaded, the odds),
//                    __bq.card(stress) the selected beast's card, __bq.foul() a Dungbull's episode in the work room
//                    (its machines at -50%), __bq.implant() a Fourhand on the Implant Table (sparks), __bq.grid() the
//                    BEASTS screen's work grid, __bq.capture() a baited Cage Trap and the drone's lead,
//                    __bq.eval20() 20 pairings bred through the ranch (crossover, not clones)
// window.__bq drives the checks and the screenshots from {eval} steps (see the bottom of this file).
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import { TITAN_BUILD } from '../life/titans';
import { ARCHETYPES, archetypeGenome } from './archetypes';
import { designOf } from './pheno';
import { fitOf } from './implants';
import { roomsOf } from '../rooms/system';
import { outline, segments, boundsOf } from '../rooms/grid';
import type { Room } from '../rooms/rooms';
import { ranchOf, type Rt } from './ranch';
import { ARCHETYPE } from './archetypes';
import { wildGenome, SLOTS, type Genome } from './genome';
import { conceive, deliver, scores, tier, body, type Beast } from './beast';
import { allowedJobs } from './jobs';
import { Rand } from '../core/rand';
import { FODDER, trapDoor, trapShut } from './furniture';
import type { ItemId } from '../factory/items';

export async function runGame(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 11), biome = (P.get('biome') ?? 'meadow') as import('../world/region').BiomeKey;
  TITAN_BUILD.mode = 'sync';
  const { Game } = await import('../game/game');
  try { localStorage.removeItem(`oddworld.colony.${seed}`); } catch { /* storage off */ }
  const g = new Game(engine, input, { seed, biome, story: false });
  engine.setScreen(g);
  g.cam.edgePan = false;
  const pod = g.colony!.pod;
  const scene = P.get('scene') ?? 'arch';
  const Q = {
    g,
    look: (x: number, z: number, d = 22, yawDeg?: number) => { g.cam.lookAt(x, z, true); g.cam.dist = g.cam.distGoal = d; if (yawDeg !== undefined) g.cam.yaw = g.cam.yawGoal = (yawDeg * Math.PI) / 180; return [x, z]; },
    arch: [] as { id: string; x: number; z: number; sp?: unknown }[],
    /** each archetype's realistic model: arrived (its .glb baked, a splice composed) or still a placeholder */
    models: () => Q.arch.map((a) => { let st = 'none'; try { const m = (a.sp as { model?: { live?: Set<unknown>; geo?: { index?: { count: number } } } } | undefined)?.model; st = !m ? 'none' : m.live ? 'WAITING' : `ok ${m.geo?.index?.count ?? 0}`; } catch (e) { st = 'error ' + String(e); } return `${a.id}:${st}`; }).join(' '),
    /** screenshot hygiene: no subtitles or talk card, no float slips */
    clean: () => {
      if (!document.getElementById('bq-css')) { const st = document.createElement('style'); st.id = 'bq-css'; st.textContent = '.sub7{display:none!important}'; document.head.append(st); }
      return true;
    },
    /** the family tree on its RANCH LINEAGES page */
    tree: async () => {
      const { TreeScreen } = await import('../ui/tree');
      engine.push(new TreeScreen(g.run.reg, { close: () => engine.pop(), time: g.world.time, ranch: true }));
      return true;
    },
    /** clear the plants off a yard (a pen's trampled ground) */
    yard: (x0: number, z0: number, x1: number, z1: number) => {
      const F = g.world.flora, cut: number[] = [];
      F.near((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1, (i) => { if (F.x[i] >= x0 && F.x[i] <= x1 && F.z[i] >= z0 && F.z[i] <= z1) cut.push(i); });
      for (const i of cut) F.remove(i);
      return cut.length;
    },
  };
  (window as unknown as { __bq: typeof Q }).__bq = Q;
  if (scene === 'arch') {
    // a row of the ten in front of the pod, facing the camera's left so the flank shows
    const [ax, az] = findYard(g, 22, 13);
    Q.yard(ax - 2, az - 3, ax + 22, az + 11);
    ARCHETYPES.forEach((a, i) => {
      const gen = archetypeGenome(a, 3);
      const d = designOf(gen, { fit: fitOf(a.implants.map((id) => ({ id, wear: 0 }))) });
      const sp = g.run.reg.add(d, 'veyr', null, 'beast', g.world.time);
      const x = ax + 1.5 + (i % 5) * 4.4, z = az + 2 + Math.floor(i / 5) * 5.5;
      const c = g.world.spawn(sp, 'veyr', x, z, false);
      if (!c) return;
      c.yaw = -0.9; c.order = { kind: 'hold', x: c.x, z: c.z }; (c as unknown as { __job?: number }).__job = 1;
      Q.arch.push({ id: a.id, x: c.x, z: c.z, sp });
    });
    const cx = ax + 10.3, cz = az + 4.75;
    console.log(`BQ arch: ${Q.arch.length}/10 at ${ax},${az}: ${Q.arch.map((a) => a.id).join(',')}`);
    if (P.has('close')) Q.look(Number(P.get('fx') ?? ax), Number(P.get('fz') ?? az), Number(P.get('dist') ?? 9), Number(P.get('yaw') ?? 200));
    else Q.look(cx, cz, Number(P.get('dist') ?? 26), Number(P.get('yaw') ?? 200));
  }
  if (scene === 'ranch') Object.assign(window as unknown as Record<string, unknown>, { __bq: Object.assign(Q, ranchScene(g)) });
}

/** a room finished on the spot (its shell delivered and laid), a door on its south wall */
function room(g: Game, x: number, z: number, w: number, d: number, floor: string | null = null): Room | null {
  const sys = roomsOf(g); if (!sys) return null;
  const o = outline({ x, z, w, d }), seg = segments(o).find((q) => q.nz === 1 && !q.corner0 && !q.corner1) ?? segments(o)[0];
  const r = sys.place(o, 'plank', { floor: floor as never, openings: [{ kind: 'door', seg: seg.key }] as never });
  if (!r) { console.warn('BQ room refused', x, z, sys.siteWhy(o)); return null; }
  for (const [id, n] of Object.entries(r.shell.need)) r.shell.deliver(id, Math.ceil(n));
  r.shell.laid = r.shell.plan.work;
  return r;
}
export function ranchScene(g: Game) {
  const R = ranchOf(g)!, f = g.factory, sys = roomsOf(g)!;
  const [ax, az] = findYard(g, 32, 12, [[0, 0, 9, 5]]);
  const yard = (x0: number, z0: number, x1: number, z1: number) => { const F = g.world.flora, cut: number[] = []; F.near((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1, (i) => { if (F.x[i] >= x0 && F.x[i] <= x1 && F.z[i] >= z0 && F.z[i] <= z1) cut.push(i); }); for (const i of cut) F.remove(i); };
  yard(ax - 3, az - 3, ax + 33, az + 19);
  const put = (kind: string, x: number, z: number, r = 0) => { const b = f.place(kind as never, Math.round(x), Math.round(z), r, true); if (!b) console.warn('BQ place refused', kind, x, z, f.why(kind as never, Math.round(x), Math.round(z), r, true)); else { b.rise = 1; } return b; };
  // the Pen, the Breeding Pen and the work room: each on the nearest ground the rooms system takes (its 0.4 m step
  // rule: rooms sized to fit the rolling meadow), searched outward from the yard, trees cleared
  const siteFor = (w: number, d: number, fx: number, fz: number): [number, number] | null => {
    for (let r = 0; r < 70; r += 1) for (let k = 0, n = Math.max(1, Math.round(r * 3)); k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = Math.round(fx + Math.cos(a) * r), z = Math.round(fz + Math.sin(a) * r);
      const why = sys.siteReasons(outline({ x, z, w, d })).filter((q) => !/tree|plant/i.test(q));
      if (!why.length) return [x, z];
    }
    return null;
  };
  const roomAt = (w: number, d: number, fx: number, fz: number, floor: string | null = null) => {
    const at = siteFor(w, d, fx, fz); if (!at) { console.warn('BQ no site for a room', w, d); return null; }
    yard(at[0] - 1, at[1] - 1, at[0] + w + 1, at[1] + d + 1);
    return room(g, at[0], at[1], w, d, floor);
  };
  // 9 x 5 pens: the straw beds are 2 x 3 stalls (art-bio's model, the beasts are cow-sized)
  const pen = roomAt(9, 5, ax, az), P0 = pen ? boundsOf(pen.outline) : null;
  const bpen = roomAt(9, 5, P0 ? P0.x1 + 1 : ax + 10, P0 ? P0.z0 : az), B0 = bpen ? boundsOf(bpen.outline) : null;
  const lab = roomAt(11, 6, B0 ? B0.x1 + 1 : ax + 20, B0 ? B0.z0 : az, 'concrete'), L0 = lab ? boundsOf(lab.outline) : null;
  const o = (q: { x0: number; z0: number } | null, dx: number, dz: number, fx: number, fz: number): [number, number] => (q ? [q.x0 + dx, q.z0 + dz] : [fx + dx, fz + dz]);
  const pp = (dx: number, dz: number) => o(P0, dx, dz, ax, az), bp = (dx: number, dz: number) => o(B0, dx, dz, ax + 10, az), lp = (dx: number, dz: number) => o(L0, dx, dz, ax + 20, az);
  const troughs = [put('trough', ...pp(1, 1)), put('trough', ...bp(1, 1))];
  // trough 2 x 1 at (1,1); straw beds 2 x 3: (1,2) under the trough, (4,1) and (6,1) along the back; the nest 2 x 2
  put('straw_bed', ...pp(1, 2)); put('straw_bed', ...pp(4, 1)); put('straw_bed', ...pp(6, 1));
  put('nest', ...bp(4, 1)); put('straw_bed', ...bp(1, 2)); put('straw_bed', ...bp(6, 1));
  // the lab (11 x 6): Implant Table 3 x 2, Splice Rig 2 x 2, Constructor 2 x 2 along the back; Sampler 2 x 2,
  // Sequencer 3 x 3 and Smelter 2 x 2 in front
  const table = put('implant_table', ...lp(1, 1)), rig = put('splice_rig', ...lp(5, 1)), samp = put('sampler', ...lp(1, 3)), seq = put('sequencer', ...lp(3, 3));
  const smelter = put('smelter', ...lp(7, 3)), cons = put('constructor', ...lp(8, 1));
  const [tx, tz] = pp(2, 8);
  const trap = put('cage_trap', tx, tz);
  // the Shearing Post in the yard beside the Pen (the Puffram's fleece is clipped there)
  const post = put('shearing_post', ...pp(5, 7));
  for (const t of troughs) t?.inBuf.set(FODDER() as ItemId, 24);
  // the yard inside the control signal, as a player would have it (relay masts every 22 m out from the pod): the
  // carrier that brings a caught beast home on its lead does not lose the drone at the trap
  const col = g.colony;
  if (col) for (const [x, z] of [[tx, tz], [ax + 16, az + 6], [ax + 32, az + 12]] as [number, number][]) {
    for (let n = 0; n < 6 && col.signalAt(x, z) < 1; n++) {
      const p = col.pod, d = Math.hypot(x - p.x, z - p.z), reach = Math.max(0, ...col.structures.filter((q) => q.kind === 'relay').map((q) => Math.hypot(q.x - p.x, q.z - p.z) * (((q.x - p.x) * (x - p.x) + (q.z - p.z) * (z - p.z)) / (Math.hypot(q.x - p.x, q.z - p.z) * d || 1))));
      const at = Math.min(d - 2, reach + 22);
      let mx = p.x + ((x - p.x) / d) * at, mz = p.z + ((z - p.z) / d) * at;
      for (let k = 0; k < 12 && col.placeWhy(mx, mz); k++) { mx += Math.cos(k * 2.1) * 2.5; mz += Math.sin(k * 2.1) * 2.5; }
      col.addStructure('relay', mx, mz, true);
    }
  }
  sys.set.tick();
  const homes = { pen: pen?.id ?? null, bpen: bpen?.id ?? null, lab: lab?.id ?? null };
  // the cutaway on the three rooms (roofs at 15%, the near walls down): the beasts inside are seen
  for (const r of [pen, bpen, lab]) if (r) sys.cutaway(r.id, true);
  const add = (gen: Genome, home: Room | null, o: { implants?: string[]; stress?: number } = {}) => {
    const [x, z] = home ? R.spotIn(home) : [ax + 5, az + 10];
    const rt = R.addBeast(gen, x, z, { home: home?.id ?? null, implants: o.implants, stress: o.stress });
    return rt;
  };
  const arch = (id: string, home: Room | null, o: { stress?: number } = {}) => { const a = ARCHETYPE[id]; return add(archetypeGenome(a, 3 + id.length), home, { implants: a.implants, stress: o.stress }); };
  const mother = add(wildGenome('mossback', 41), bpen), father = add(wildGenome('gapejaw', 77), bpen);
  const dung = arch('dungbull', lab), four = arch('fourhand', pen), bul = arch('bulwark', pen), puff = arch('puffram', pen), stride = arch('longstride', pen);
  console.log(`BQ ranch: rooms ${[pen, bpen, lab].map((r) => r ? `${r.type ?? r.label()}@${boundsOf(r.outline).x0},${boundsOf(r.outline).z0}` : 'x').join(' ')} beasts ${R.all().length} near ${ax},${az}`);
  const look = (x: number, z: number, d: number, yaw = 200) => { g.cam.lookAt(x, z, true); g.cam.dist = g.cam.distGoal = d; g.cam.yaw = g.cam.yawGoal = (yaw * Math.PI) / 180; };
  const all = [P0, B0, L0].filter(Boolean) as { x0: number; z0: number; x1: number; z1: number }[];
  const mid: [number, number] = all.length ? [(Math.min(...all.map((q) => q.x0)) + Math.max(...all.map((q) => q.x1))) / 2, (Math.min(...all.map((q) => q.z0)) + Math.max(...all.map((q) => q.z1))) / 2] : [ax + 12, az + 4];
  look(mid[0], mid[1], 26);
  const sel = (rt: Rt | null) => { if (!rt?.c) return; for (const c of g.sel) c.selected = false; rt.c.selected = true; g.sel = [rt.c]; };
  return {
    R, rooms: homes, at: [ax, az], mid, look, table, rig, samp, seq, smelter, cons, trap, post,
    beasts: { mother, father, dung, four, bul, puff, stride },
    /** the Splice Rig: Mossback x Gapejaw with a torso and an extra-rump vial loaded */
    rig2: async () => {
      R.bank.vials.push({ slot: 'torso', sp: 'gapejaw' }, { slot: 'extra', sp: 'mossback', v: 'rump', n: 1 }, { slot: 'back', sp: 'lancehorn' });
      R.bank.samples.push(R.sampleOf(father!.b), { sp: 'scaleback', name: 'Scaleback', from: null });
      const { openRig } = await import('../ui/lab7/rig');
      const rg = await openRig(g, { mother: mother!.b.id, father: father!.b.id });
      rg?.load(R.bank.vials[0]); rg?.load(R.bank.vials[1]);
      return !!rg;
    },
    /** the selected beast's card (the rogue meter at `v`) */
    /** a beast's card (the rogue meter at v): 'calm' picks one of no temper, its ticks at 50 / 80 / 100 (a Docile
     *  head shifts them up 15, a Volatile one down 15) */
    card: (v = 72, who: 'bul' | 'four' | 'dung' | 'puff' | 'stride' | 'calm' = 'calm') => {
      const all = [bul, four, puff, stride, dung, father, mother].filter(Boolean) as Rt[];
      const rt = who === 'calm' ? all.find((q) => !body(q.b).temper) ?? all[0] : { bul, four, dung, puff, stride }[who];
      if (!rt?.c) return false; rt.b.stress.v = v; sel(rt); look(rt.c.x, rt.c.z, 14, 215); return rt.b.name;
    },
    /** the Dungbull's episode in the work room: the room fouled, its machines at -50% */
    foul: () => { if (!dung) return false; dung.b.stress.v = 100; dung.b.stress.phase = 'rogue'; dung.b.stress.until = R.now + 60; R.rogue.start(dung, 60); look(L0 ? (L0.x0 + L0.x1) / 2 : ax + 20, L0 ? (L0.z0 + L0.z1) / 2 : az + 3, 15, 205); return R.rogue.isFouled(lab?.id ?? -1); },
    /** the Fourhand booked onto the Implant Table (a neural tab from the stores) and walked there */
    implant: () => {
      if (!four?.c || !table) return 'no table';
      f.put('neural_tab' as ItemId, 2);
      const why = R.operate(four.b.id, 'neural_tab', 'install'); if (why) return why;
      four.c.x = table.x + 0.2; four.c.z = table.z + 0.2;
      look(table.x, table.z, 9, 210);
      return 'booked';
    },
    /** the BEASTS screen, the work grid (prio: the 1-4 toggle on) */
    grid: async (prio = false) => {
      for (const id of ['burrowsnout', 'loomback', 'tankfrog', 'gravelmaw', 'snapjack']) arch(id, pen);
      const { openBeasts } = await import('../ui/lab7/beasts');
      const s = openBeasts(g);
      if (prio && s) {
        (s as unknown as { prioMode: boolean }).prioMode = true;
        // each tame beast's allowed jobs ranked 1, 2, 3 in the order its body scores them
        for (const b of R.all()) { if (!b.tamed) continue; const sc = scores(b); allowedJobs(sc, tier(b)).sort((x, y) => sc[y] - sc[x]).slice(0, 3).forEach((j, i) => R.setPrio(b, j, i + 1)); }
      }
      s?.paint();
      return !!s;
    },
    /** the Puffram's fleece grown: it walks to the Shearing Post and is clipped there */
    shear: () => {
      if (!puff?.c || !post) return 'no post';
      const rt = R.rtOf(puff.b); if (rt) rt.prod = 999; puff.b.needs.food = puff.b.needs.rest = 100;
      // out in the yard a few steps from the post (the pen's door walk is not what this shot is of)
      puff.c.x = post.x + 2.6; puff.c.z = post.z + 0.4; puff.c.mind = 'idle'; puff.c.path = null;
      look(post.x, post.z, 10, 215); return 'fleece grown';
    },
    /** the trap's drop door: shut (down) or open, and the drone's lead (pole and sack) on the caught beast */
    door: (shut = true) => { if (!trap) return 'no trap'; trapDoor(trap.id, shut); look(trap.x, trap.z, 8, 215); return trapShut(trap.id); },
    /** a baited trap with a Woolpuff walking up to it (and the drone's lead once it is shut) */
    /** the drone's lead task on the caught beast (its phase), the camera on it */
    leadView: () => { const L = (g as unknown as { lead?: { tasks: { k: string; phase: string; drone: { x: number; z: number } | null }[] } }).lead; const t = L?.tasks.find((q) => q.k === 'lead'); if (t?.drone) look(t.drone.x, t.drone.z, 9, 215); return t ? t.phase : 'none'; },
    capture: (kind = 'woolpuff', near = false) => {
      if (!trap) return 'no trap';
      trap.inBuf.set(FODDER() as ItemId, 2);
      const d = (Object.values(g.run.reg.list) as { design: { beast?: string } }[]).find((s) => s.design?.beast === kind);
      const sp = d ?? g.run.reg.add(designOf(wildGenome(kind, 5)), 'wild', null, 'grazer' as never, g.world.time);
      // near: it starts a step from the bait (the walk in is slow under the headless frame rate), the door's drop is
      // the shot; else six metres out
      const c = g.world.spawn(sp as never, 'wild', trap.x + (near ? 0.6 : 6), trap.z + (near ? 0.2 : 3), false);
      // the bait is its: whatever wild beast the trap had already called in (from across the river, a slow walk) is
      // let go, so the shot is this one's catch
      const L = (q: unknown) => q as { __lure?: number; __lureT?: number; __job?: number };
      if (c) {
        for (const o of g.world.creatures) if (o !== c && L(o).__lure === trap.id) { L(o).__lure = 0; L(o).__job = 0; }
        Object.assign(L(c), { __lure: trap.id, __lureT: g.world.time, __job: 1 });
      }
      look(trap.x + 3, trap.z, 16, 200);
      return c ? 'lured' : 'no spawn';
    },
    /** 20 pairings through the ranch's own breed (conceive, deliver): each child's alleles come one from each parent,
     *  and no child is a copy of either parent */
    eval20: () => {
      const sp = ['stiltwool', 'woolpuff', 'mossback', 'scaleback', 'gapejaw', 'knuckler', 'lancehorn', 'spiracle'];
      const r = new Rand(20), rows: string[] = []; let crossover = 0, clones = 0, fromBoth = 0;
      for (let i = 0; i < 20; i++) {
        const a = R.addBeast(wildGenome(r.pick(sp), 100 + i), ax + 12, az + 12)!.b, b = R.addBeast(wildGenome(r.pick(sp), 300 + i), ax + 13, az + 12)!.b;
        const p = conceive(a, b, R.now, r, {}); p.due = R.now;
        const kids: Beast[] = deliver(a, b, R.now, () => R.nextId++);
        for (const k of kids) {
          const same = (x: Genome) => SLOTS.every((s) => JSON.stringify(x.slots[s]) === JSON.stringify(k.genome.slots[s]));
          const ok = SLOTS.every((s) => { const [k0, k1] = k.genome.slots[s]; const inA = (al: unknown) => a.genome.slots[s].some((x) => x.sp === (al as { sp: string }).sp), inB = (al: unknown) => b.genome.slots[s].some((x) => x.sp === (al as { sp: string }).sp); return (inA(k0) && inB(k1)) || (inA(k1) && inB(k0)); });
          if (ok) fromBoth++;
          if (same(a.genome) || same(b.genome)) clones++; else crossover++;
          rows.push(`${String(i + 1).padStart(2)} ${a.lineageName} x ${b.lineageName} -> ${k.lineageName}${ok ? '' : ' (mutation)'}`);
        }
        for (const x of [a, b]) { const rt = R.rtOf(x); if (rt?.c) g.world.remove(rt.c); R.rt.delete(x.id); x.dead = { cause: 'age', at: R.now }; }
      }
      const out = { pairs: 20, children: crossover + clones, crossover, clones, oneAlleleFromEach: fromBoth };
      console.log('BQ eval20', JSON.stringify(out)); for (const l of rows) console.log('BQ ' + l);
      const box = document.createElement('div'); box.className = 'k7-t16';
      Object.assign(box.style, { position: 'fixed', left: '16px', top: '16px', zIndex: '90', background: 'rgba(10,12,10,.9)', padding: '10px 14px', border: '2px solid #ffc560', whiteSpace: 'pre', lineHeight: '19px' });
      box.textContent = `EVAL: 20 PAIRS BRED IN THE RANCH\n${out.children} children · ${out.crossover} crossovers · ${out.clones} clones · ${out.oneAlleleFromEach} with one allele per slot from each parent\n\n${rows.join('\n')}`;
      document.body.append(box);
      return out;
    },
  };
}

/** a dry, level, open rectangle of ground near the pod (the rooms system's site rules, trees allowed: they are
 *  cleared), searched outward in rings; its low corner */
export function findYard(g: Game, w: number, d: number, rects: [number, number, number, number][] = [[0, 0, 6, 6], [w - 6, 0, 6, 6], [0, d - 6, 6, 6], [w - 6, d - 6, 6, 6]]): [number, number] {
  const pod = g.colony!.pod, R = g.region;
  const ok = (x0: number, z0: number) => {
    if (x0 < 4 || z0 < 4 || x0 + w > R.N - 4 || z0 + d > R.N - 4) return false;
    let lo = 1e9, hi = -1e9;
    for (let z = z0; z <= z0 + d; z += 1) for (let x = x0; x <= x0 + w; x += 1) {
      if (R.isWater(x, z) || R.isSolid(x, z)) return false;
      const h = R.heightAt(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    if (hi - lo > 1.6) return false;
    // keep clear of the pod, the wreck and Teo's camp (the rooms system's own reasons, the trees aside)
    const sys = roomsOf(g);
    if (sys) for (const [ox, oz, rw, rd] of rects) {
      const why = sys.siteReasons(outline({ x: x0 + ox, z: z0 + oz, w: rw, d: rd })).filter((r) => !/tree|plant|room/i.test(r));
      if (why.length) return false;
    }
    return true;
  };
  for (let r = 8; r < 180; r += 2) for (let k = 0, n = Math.max(24, Math.round(r * 0.8)); k < n; k++) {
    const a = (k / n) * Math.PI * 2, x0 = Math.round(pod.x + Math.cos(a) * r - w / 2), z0 = Math.round(pod.z + Math.sin(a) * r - d / 2);
    if (ok(x0, z0)) return [x0, z0];
  }
  return [Math.round(pod.x + 8), Math.round(pod.z + 6)];
}
