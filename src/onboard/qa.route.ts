// ?test=onboard (&speed=8 &seed=11): the first half hour in the real game: the PATH, Teo's lessons, the telegraphed
// death and what follows. window.__onboard drives it from {eval} steps (scripts/shot.mjs) beat by beat:
//   O.beat('landing' | 'shed' | 'trap' | 'install' | 'storm' | 'collapse' | 'grave' | 'genelab')   reach that beat
//   O.check(row)   { row, ok, missing, extra, menu }: the open features against the V9 table row (Path.expect)
//   O.menu()       the build menu's entries now (V9: at most 6 before 0:30)
//   O.look(x, z, dist?, yawDeg?)  O.clean()  O.state()
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import { Path, ROWS, entryOf, type StepKey } from '../research/path';
import { FDEFS, FKINDS } from '../factory/defs';
import { buildingLock } from '../logistics/unlocks';
import { roomsOf } from '../rooms/system';
import { outline } from '../rooms/grid';
import { SHELL_MATS } from '../rooms/materials';
import type { Room } from '../rooms/rooms';

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const { Game } = await import('../game/game');
  const seed = Number(P.get('seed') ?? 11);
  try { localStorage.removeItem(`oddworld.colony.${seed}`); } catch { /* storage off */ }
  const g: Game = new Game(engine, input, { seed, biome: (P.get('biome') ?? 'meadow') as never });
  engine.setScreen(g);
  const G = g as unknown as Record<string, any>;
  g.speed = Number(P.get('speed') ?? 8);
  if (!G.colony?.ready) g.beginStory();
  const path = (): Path => G.path;
  const pod = () => G.colony?.pod ?? { x: 0, z: 0 };
  const log = (s: string) => console.log('[onboard] ' + s);

  /** the build menu's entries: open kinds (not hidden), grouped by their menu entry */
  const menu = () => {
    const open = FKINDS.filter((k) => { const l = buildingLock(g, k); return l.ok && !l.hidden; });
    const entries = [...new Set(open.map((k) => entryOf(k)))].filter((e) => e !== 'pod');
    return { n: entries.length, entries, kinds: open };
  };
  const check = (row: number) => {
    const want = Path.expect(row), have = path().features();
    const missing = want.filter((f) => !have.includes(f)), extra = have.filter((f) => !want.includes(f));
    const m = menu(), t = Math.round(G.world?.time ?? 0);
    const out = { row, trigger: ROWS[row]?.trigger, ok: !missing.length && !extra.length, missing, extra, menu: m.n, entries: m.entries, menuOk: ROWS[row].min >= 30 || m.n <= 6, t, ci: path().ci, tier: path().tier };
    log(`${out.ok ? 'ok  ' : 'FAIL'} row ${row} (${ROWS[row].t} ${ROWS[row].trigger}): ${have.length} features${missing.length ? ' missing ' + missing.join(',') : ''}${extra.length ? ' extra ' + extra.join(',') : ''} · menu ${m.n} [${m.entries.join(', ')}] ${out.menuOk ? 'ok' : 'FAIL'}`);
    return out;
  };
  const look = (x: number, z: number, d = 22, yawDeg?: number) => { g.cam.lookAt(x, z, true); g.cam.dist = g.cam.distGoal = d; if (yawDeg !== undefined) g.cam.yaw = g.cam.yawGoal = (yawDeg * Math.PI) / 180; return [x, z]; };
  const step = (k: StepKey, n = 99) => { path().step(k, n); path().tick(); };

  // ---------------------------------------------------------------- the world bits each beat needs
  let shed: Room | null = null;
  const room = (w: number, d: number, dx: number, dz: number, mat = 'plank') => {
    const sys = roomsOf(g); if (!sys) return null;
    const p = pod();
    for (let k = 0; k < 120; k++) {
      const x = Math.floor(p.x + dx + ((k % 8) - 3.5) * 2.5), z = Math.floor(p.z + dz + Math.floor(k / 8) * 2);
      const o = outline({ x, z, w, d }); if (sys.siteWhy(o)) continue;
      const r = sys.place(o, mat as never); if (!r) continue;
      r.addOpening('door', x + Math.floor(w / 2), z + d);
      for (const [id, n] of Object.entries(r.shell.need)) r.shell.deliver(id, Math.ceil(n - 1e-6));
      r.shell.laid = r.shell.cap();
      void SHELL_MATS;
      return r;
    }
    return null;
  };
  const place = (kind: string, dx: number, dz: number) => {
    if (!FDEFS[kind]) { log(`no building kind ${kind} yet`); return null; }
    const p = pod();
    for (let k = 0; k < 40; k++) { const b = G.factory?.place?.(kind, Math.floor(p.x + dx + (k % 5) * 2), Math.floor(p.z + dz + Math.floor(k / 5) * 2), 0, true); if (b) return b; }
    log(`could not place ${kind}`); return null;
  };
  const clean = () => { document.querySelectorAll('.k7-toast, .toast').forEach((e) => (e as HTMLElement).style.display = 'none'); };

  const beats: Record<string, () => unknown> = {
    landing: () => { look(pod().x + 4, pod().z + 4, 20, 35); return check(0); },
    shed: () => {
      step('plates', 10); const c1 = check(1);
      shed = room(4, 4, 6, 4); path().tick();
      if (shed) look(shed.outline.rects[0].x + 2, shed.outline.rects[0].z + 2, 16, 30);
      return { c1, shed: !!shed, enclosed: shed?.enclosed, type: shed?.type };
    },
    machines: () => { step('shed', 1); return check(2); },
    trap: () => {
      if (!path().done('shed')) step('shed', 1);
      place('miner1', -8, 4); step('machine_plate', 1); const c = check(3);
      const b = place('cage_trap', 10, -6);
      if (b) look(b.x, b.z, 12, 25);
      return { c, trap: !!b };
    },
    install: () => {
      step('capture', 1); const c = check(4);
      const t = place('implant_table', -6, -6); if (t) look(t.x, t.z, 12, 40);
      return { c, table: !!t };
    },
    storm: () => {
      step('hauls', 1); const c = check(5);
      G.teo?.hurry?.();
      const gd = G.guide; if (gd) look(gd.x, gd.z, 11, 20);
      return { c, teo: G.teo?.state };
    },
    // the storm's lead-in (45 game seconds) is skipped: the scene starts now
    collapse: () => {
      const D = G.director, S = G.teo?.state;
      if (S && S.storm < 0) G.teo?.tick?.(0.016);
      if (D && !D.busy && !D.done?.has?.('fallen')) D.trigger('fallen');
      return { busy: D?.busy, storm: S?.storm, cine: document.body.classList.contains('cine-on') };
    },
    grave: () => { const c = check(6); const gr = G.teo?.state?.grave; if (gr) look(gr.x, gr.z, 9, 20); return { c, grave: gr, dead: G.teo?.state?.dead }; },
    genelab: () => {
      step('second_species', 1); const c = check(7);
      const lab = room(5, 4, -10, -10, 'plank');
      look(pod().x, pod().z, 22, 10);
      return { c, lab: !!lab };
    },
  };
  const O = {
    g, path, check, menu, look, clean, step,
    beat: (id: string) => { try { const r = beats[id]?.(); log(`beat ${id}: ${JSON.stringify(r)}`); return r; } catch (e) { console.error('beat', id, e); return { error: String(e) }; } },
    state: () => ({ t: Math.round(G.world?.time ?? 0), rows: [...path().rows], steps: path().steps, ci: path().ci, tier: path().tier, quests: G.quests?.active?.().map((a: { q: { id: string } }) => a.q.id), teo: G.teo?.state, dock: [...document.querySelectorAll('[data-dock]')].map((e) => `${(e as HTMLElement).dataset.dock}:${(e as HTMLElement).dataset.u7 ?? ''}:${(e as HTMLElement).style.display || 'show'}`) }),
  };
  (window as unknown as { __onboard: unknown }).__onboard = O;
  log(`ready: seed ${seed}, speed ${g.speed}`);
}
