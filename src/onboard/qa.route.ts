// ?test=onboard (&speed=8 &seed=11): the first half hour in the real game: the PATH, Teo's lessons, the telegraphed
// death and what follows. window.__onboard drives it from {eval} steps (scripts/shot.mjs) beat by beat:
//   O.beat('landing' | 'shed' | 'machines' | 'trap' | 'install' | 'storm' | 'collapse' | 'grave' | 'genelab')
//   O.check(row)   { row, ok, missing, extra, menu }: the open features against the V9 table row (Path.expect)
//   O.menu()       the build menu's entries now (V9: at most 6 before 0:30)
//   O.until(what, maxMs, freeze?)   a Promise that settles when 'table' | 'hauls' | 'cine' | 'strike' | 'carry' | 'lines'
//                  | 'grave' | 'dead' | 'row7' holds (a trigger met early waits its row's turn: the QA's gap is 20 s, the
//                  game's 120); the scene's beats (body[data-fallen]) can freeze the scene's clock on the frame they land
//   O.cineSpeed(k) the scene's clock runs k x (software GL draws ~1.5 fps; the scene itself is unchanged); after a
//                  freeze, O.cineSpeed(k) runs it on
//   O.look(x, z, dist?, yawDeg?)  O.clean()  O.state()
// The beats are real where the colony's own systems can play them: the pen is a room with a trough and a straw bed,
// the catch is a Stiltwool put in it (the ranch's QA hook), the Neural Tab goes in at the Implant Table through the
// ranch's own operation (the tab stocked for the scene), the second species is a Mossback in the same pen.
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import { Path, ROWS, entryOf, menuCap, type StepKey } from '../research/path';
import { FDEFS, FKINDS } from '../factory/defs';
import { buildingLock } from '../logistics/unlocks';
import { roomsOf } from '../rooms/system';
import { outline, segments, boundsOf } from '../rooms/grid';
import { ranchOf } from '../beasts/ranch';
import type { Room } from '../rooms/rooms';

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  // the harness prints only the first 120 console lines: keep the QA's own lines and the errors (each text twice)
  const seen = new Map<string, number>();
  for (const k of ['log', 'info', 'debug', 'warn'] as const) { const f = console[k].bind(console); console[k] = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('[onboard]')) f(...a); }; }
  { const f = console.error.bind(console); console.error = (...a: unknown[]) => { const key = String(a[0]).slice(0, 80), n = (seen.get(key) ?? 0) + 1; seen.set(key, n); if (n <= 2) f(...a); }; }
  const { Game } = await import('../game/game');
  const seed = Number(P.get('seed') ?? 11);
  try { localStorage.removeItem(`oddworld.colony.${seed}`); localStorage.removeItem(`oddworld.beasts.${seed}`); } catch { /* storage off */ }
  const g: Game = new Game(engine, input, { seed, biome: (P.get('biome') ?? 'meadow') as never });
  engine.setScreen(g);
  const G = g as unknown as Record<string, any>;
  g.speed = Number(P.get('speed') ?? 8);
  if (!G.colony?.ready) g.beginStory();
  const path = (): Path => G.path;
  const pod = () => G.colony?.pod ?? { x: 0, z: 0 };
  const log = (s: string) => console.log('[onboard] ' + s);

  /** the build menu's entries: open kinds (not hidden), grouped by their menu entry (counted even while BUILD is shut) */
  const menu = () => {
    const open = FKINDS.filter((k) => { const l = buildingLock(g, k); return l.ok && !l.hidden; });
    const entries = [...new Set(open.map((k) => entryOf(k)))];
    return { n: entries.length, entries, kinds: open, build: path().has('dock:build') };
  };
  const check = (row: number) => {
    const want = Path.expect(row), have = path().features();
    const missing = want.filter((f) => !have.includes(f)), extra = have.filter((f) => !want.includes(f));
    const m = menu(), t = Math.round(G.world?.time ?? 0);
    const out = { row, trigger: ROWS[row]?.trigger, ok: !missing.length && !extra.length, missing, extra, menu: m.n, entries: m.entries, build: m.build, menuOk: m.n <= menuCap(ROWS[row].min), t, ci: path().ci, tier: path().tier };
    log(`${out.ok ? 'ok  ' : 'FAIL'} row ${row} (${ROWS[row].t} ${ROWS[row].trigger}): ${have.length} features${missing.length ? ' missing ' + missing.join(',') : ''}${extra.length ? ' extra ' + extra.join(',') : ''} · menu ${m.n} [${m.entries.join(', ')}] ${out.menuOk ? 'ok' : 'FAIL'}`);
    return out;
  };
  const look = (x: number, z: number, d = 22, yawDeg?: number) => { g.cam.lookAt(x, z, true); g.cam.dist = g.cam.distGoal = d; if (yawDeg !== undefined) g.cam.yaw = g.cam.yawGoal = (yawDeg * Math.PI) / 180; return [x, z]; };
  const step = (k: StepKey, n = 99) => { path().step(k, n); path().tick(); };
  /** a beat starts with an empty subtitle strip: the lines it shows are its own */
  const fresh = () => { try { G.subs?.clear?.(); } catch { /* no strip */ } };

  // ---------------------------------------------------------------- the world bits each beat needs
  let shed: Room | null = null, pen: Room | null = null, table: any = null, catchId = -1;
  /** a finished plank room w x d near the pod (offset dx, dz), its door on the south wall, trees in its yard cleared */
  const room = (w: number, d: number, dx: number, dz: number) => {
    const sys = roomsOf(g); if (!sys) return null;
    const p = pod();
    for (let k = 0; k < 160; k++) {
      const x = Math.floor(p.x + dx + ((k % 8) - 3.5) * 2.5), z = Math.floor(p.z + dz + (Math.floor(k / 8) - 2) * 2);
      const o = outline({ x, z, w, d });
      if (sys.siteReasons(o).some((q) => !/tree|plant/i.test(q))) continue;
      const F = G.world.flora, cut: number[] = [];
      F.near(x + w / 2, z + d / 2, Math.hypot(w, d) / 2 + 2, (i: number) => { if (F.x[i] >= x - 1 && F.x[i] <= x + w + 1 && F.z[i] >= z - 1 && F.z[i] <= z + d + 1) cut.push(i); });
      for (const i of cut) F.remove(i);
      const seg = segments(o).find((q) => q.nz === 1 && !q.corner0 && !q.corner1) ?? segments(o)[0];
      const r = sys.place(o, 'plank', { openings: [{ kind: 'door', seg: seg.key }] as never }); if (!r) continue;
      for (const [id, n] of Object.entries(r.shell.need)) r.shell.deliver(id, Math.ceil(n - 1e-6));
      r.shell.laid = r.shell.plan.work;
      return r;
    }
    return null;
  };
  const place = (kind: string, x: number, z: number) => {
    if (!FDEFS[kind]) { log(`no building kind ${kind} yet`); return null; }
    const b = G.factory?.place?.(kind, Math.round(x), Math.round(z), 0, true);
    if (b) b.rise = 1; else log(`could not place ${kind} at ${Math.round(x)},${Math.round(z)}`);
    return b ?? null;
  };
  /** place near (x, z), trying a few spots */
  const placeNear = (kind: string, x: number, z: number) => {
    for (let k = 0; k < 30; k++) { const b = G.factory?.place?.(kind, Math.round(x + (k % 6) * 2 - 5), Math.round(z + Math.floor(k / 6) * 2), 0, true); if (b) { b.rise = 1; return b; } }
    log(`could not place ${kind} near ${Math.round(x)},${Math.round(z)}`); return null;
  };
  const lookRoom = (r: Room | null, d: number, yaw: number) => { if (!r) return; const b = boundsOf(r.outline); look(b.cx, b.cz, d, yaw); };
  /** a beast of a species into the pen (tame: the catch has settled), through the ranch's own hook */
  const addToPen = (sp: string, s: number) => {
    const R = ranchOf(g); if (!R || !pen) { log('no ranch or pen'); return null; }
    const [x, z] = R.spotIn(pen);
    const rt = R.addBeast(R.wildGenome(sp, s), x, z, { home: pen.id, stress: 45 });
    return rt?.b ?? null;
  };
  const clean = () => { document.querySelectorAll('.k7-toast, .toast').forEach((e) => (e as HTMLElement).style.display = 'none'); };

  const beats: Record<string, () => unknown> = {
    landing: () => {
      path().gap = 20;
      const gd = G.guide, p = pod();
      look(gd ? (p.x * 0.45 + gd.x * 0.55) : p.x + 4, gd ? (p.z * 0.45 + gd.z * 0.55) : p.z + 4, 17, 30);
      return check(0);
    },
    shed: () => {
      fresh(); step('plates', 10); const c1 = check(1);
      shed = room(4, 4, 7, 5); roomsOf(g)?.set.tick(); path().tick();
      lookRoom(shed, 15, 30);
      return { c1, shed: !!shed, enclosed: shed?.enclosed, type: shed?.type };
    },
    machines: () => { if (!path().done('shed')) step('shed', 1); return check(2); },
    trap: () => {
      fresh();
      if (!path().done('shed')) step('shed', 1);
      const p = pod();
      placeNear('miner1', p.x - 10, p.z + 3); step('machine_plate', 1); const c = check(3);
      // the pen the catch will live in (trough, straw bed) and the baited trap outside it
      pen = room(6, 5, -8, -9);
      if (pen) {
        const b = boundsOf(pen.outline);
        const tr = place('trough', b.x0 + 1, b.z0 + 1), bed = place('straw_bed', b.x0 + 1, b.z0 + 3);
        if (tr) tr.inBuf?.set?.('fodder', 24);
        void bed;
        roomsOf(g)?.set.tick();
        const trap = placeNear('cage_trap', b.x1 + 3, b.z0 - 1);
        if (trap) trap.inBuf?.set?.('fodder', 2);
        look((b.cx + (trap?.x ?? b.cx)) / 2, (b.cz + (trap?.z ?? b.cz)) / 2, 15, 210);
        return { c, pen: pen.type, trap: !!trap };
      }
      return { c, pen: null };
    },
    install: () => {
      fresh();
      const bt = addToPen('stiltwool', 7); catchId = bt?.id ?? -1;
      if (!path().done('capture')) step('capture', 1);
      const c = check(4);
      // the Implant Table in the pen's corner, the tab stocked for the scene, then the ranch's own operation
      if (pen) { const b = boundsOf(pen.outline); table = place('implant_table', b.x1 - 3, b.z0 + 1); roomsOf(g)?.set.tick(); }
      try { G.factory?.add?.('neural_tab', 1, pod().x, pod().z); } catch (e) { log('stock ' + e); }
      const R = ranchOf(g), why = R && bt ? R.operate(bt.id, 'neural_tab', 'install') : 'no beast';
      if (table) look(table.x, table.z, 10, 215);
      return { c, beast: bt ? `${bt.name} the ${bt.lineageName}` : null, op: why ?? 'booked' };
    },
    storm: () => {
      fresh();
      if (!path().done('hauls')) step('hauls', 1);
      const c = check(5);
      G.teo?.hurry?.();
      const gd = G.guide; if (gd) look(gd.x, gd.z, 9, 25);
      const b = ranchOf(g)?.byId(catchId);
      return { c, teo: G.teo?.state, jobs: b?.jobs, implants: b?.implants?.map((i: { id: string }) => i.id) };
    },
    // the storm's lead-in (45 game seconds) is skipped: the scene starts now
    collapse: () => {
      fresh();
      const D = G.director, S = G.teo?.state;
      // Teo's notebook cards stay up long enough to be shot at a frame or two a second
      if (G.notes) G.notes.linger = 5;
      if (S && S.storm < 0) G.teo?.tick?.(0.016);
      if (D && !D.busy && !D.done?.has?.('fallen')) D.trigger('fallen');
      return { busy: D?.busy, storm: S?.storm, cine: document.body.classList.contains('cine-on') };
    },
    grave: () => { const c = check(6); const gr = G.teo?.state?.grave; if (gr) look(gr.x, gr.z, 6.5, 20); return { c, grave: gr, dead: G.teo?.state?.dead, crisis: G.teo?.state?.crisis, food: ranchOf(g)?.byId(catchId)?.needs?.food }; },
    genelab: () => {
      fresh();
      const b2 = addToPen('mossback', 23);
      if (!path().done('second_species')) step('second_species', 1);
      lookRoom(pen, 14, 200);
      // the row opens in its turn (O.until('row7'), then O.check(7))
      return { waiting: path().waiting(7), open: path().rows.has(7), second: b2 ? `${b2.name} the ${b2.lineageName}` : null };
    },
  };
  /** the fallen scene's beat (story/fallen.ts marks body[data-fallen]) reached or passed */
  const BEATS = ['storm', 'strike', 'carry', 'lines', 'grave'];
  const beatAt = (b: string) => { const i = BEATS.indexOf(document.body.dataset.fallen ?? ''); return i >= 0 && i >= BEATS.indexOf(b); };
  /** the scene's clock: k x, or held still from the frame a beat lands (until(what, ms, true)) */
  let cineK = 1, freezeOn = '';
  const cine = () => {
    const c = G.director?.st?.cine;
    if (c && !c.__qaK) { const u0 = c.update.bind(c); c.update = (dt: number) => { if (freezeOn && holds[freezeOn]?.()) { log(`scene held on ${freezeOn}`); freezeOn = ''; cineK = 0; } u0(dt * cineK); }; c.__qaK = true; }
    return c;
  };
  /** what until() waits for */
  const holds: Record<string, () => boolean> = {
    hauls: () => path().done('hauls'),
    table: () => ranchOf(g)?.rtOf(catchId)?.op?.phase === 'table',
    cine: () => document.body.classList.contains('cine-on'),
    strike: () => beatAt('strike'),
    carry: () => beatAt('carry'),
    lines: () => beatAt('lines'),
    grave: () => beatAt('grave'),
    dead: () => !!G.teo?.state?.dead,
    row7: () => path().rows.has(7),
  };
  const O = {
    g, path, check, menu, look, clean, step,
    beat: (id: string) => { try { const r = beats[id]?.(); log(`beat ${id}: ${JSON.stringify(r)}`); return r; } catch (e) { console.error('beat', id, e); return { error: String(e) }; } },
    until: (what: string, max = 120000, freeze = false) => new Promise((res) => { if (freeze) { cine(); freezeOn = what; } const t0 = performance.now(), f = () => { const ok = holds[what]?.() ?? false; if (ok || performance.now() - t0 > max) res({ what, ok, ms: Math.round(performance.now() - t0), t: Math.round(G.world?.time ?? 0) }); else setTimeout(f, 250); }; f(); }),
    cineSpeed: (k: number) => { cineK = k; return !!cine(); },
    state: () => ({ t: Math.round(G.world?.time ?? 0), rows: [...path().rows], steps: path().steps, ci: path().ci, tier: path().tier, quests: G.quests?.active?.().map((a: { q: { id: string } }) => a.q.id), teo: G.teo?.state, herd: (ranchOf(g)?.all() ?? []).map((b) => `${b.name}:${b.lineageName}:${b.jobs.join('+')}:${b.implants.map((i) => i.id).join('+')}:food${Math.round(b.needs.food)}:stress${Math.round(b.stress.v)}`), dock: [...document.querySelectorAll('[data-dock]')].map((e) => { const el = e as HTMLElement, bay = (el.closest('[data-bay]') as HTMLElement | null) ?? el; return `${el.dataset.dock}:${el.dataset.u7 ?? ''}:${bay.style.display === 'none' ? 'hidden' : 'shown'}`; }) }),
  };
  (window as unknown as { __onboard: unknown }).__onboard = O;
  log(`ready: seed ${seed}, speed ${g.speed}`);
}
