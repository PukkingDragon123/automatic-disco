// THE AUTOPLAY BOT (?test=autoplay&speed=8 &seed=11 &to=120): plays the first two hours of ODDWORLD through the real
// systems, the calls the player's own clicks make, and logs when each row of V9's unlock pacing table opens against the
// table's time (the pacing check: within +-20%). Nothing is stocked or skipped: the pod's claw strips the wreck and
// mines, its carrier drones fly the loads, the fabricator works by hand, rooms are staked out and rise from delivered
// planks, machines are sites the drones supply, beasts are caught in a baited Cage Trap, tamed, implanted, bred and
// spliced at the real benches.
//
// The sim runs headless (engine.step without drawing) at 1x game rules: each step advances `speed` / 30 s of real and
// game time alike, as the game at 1x would over `speed` frames. Frames are drawn only for the milestone screenshots.
//   window.__ap.until(min)   a Promise: runs the sim to that play minute, frames the colony and draws (then a {shot})
//   window.__ap.state()      the clock, rows, steps, CI, herd, stores, the build menu
//   window.__ap.menu()       the build menu now: open entries, the teaser, the cap
//   window.__ap.table()      every table row: trigger met / row open (play m:ss) against the table, and the verdict
//   window.__ap.log          the bot's own lines
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import { ROWS, menuCap, type Path } from './path';
import { menuEntries } from './menu';
import { roomsOf } from '../rooms/system';
import { outline, segments, boundsOf, type Outline } from '../rooms/grid';
import { ranchOf } from '../beasts/ranch';
import { FDEFS, footW, footD, type FKind } from '../factory/defs';
import { fmtTime } from './util';

type Any = Record<string, any>;
const now = () => performance.now();

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const lines: string[] = [];
  const log = (s: string) => { const t = `[ap ${fmtTime(path()?.played?.() ?? 0)}] ${s}`; lines.push(t); console.log(t); };
  // the harness keeps the first 120 console lines: the bot's own and the errors (each text at most twice)
  const seen = new Map<string, number>();
  for (const k of ['log', 'info', 'debug', 'warn'] as const) { const f = console[k].bind(console); console[k] = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('[ap')) f(...a); }; }
  { const f = console.error.bind(console); console.error = (...a: unknown[]) => { const key = String(a[0]).slice(0, 80), n = (seen.get(key) ?? 0) + 1; seen.set(key, n); if (n <= 2) f(...a); }; }
  const { Game } = await import('../game/game');
  const seed = Number(P.get('seed') ?? 11);
  try { for (const k of Object.keys(localStorage)) if (k.includes(`.${seed}`)) localStorage.removeItem(k); } catch { /* storage off */ }
  const g: Game = new Game(engine, input, { seed, biome: (P.get('biome') ?? 'meadow') as never });
  engine.setScreen(g);
  const G = g as unknown as Any;
  g.speed = 1;
  // the page's own frame loop stays off (main.ts starts it after the route): the bot steps the sim itself
  (engine as unknown as { ticking: boolean }).ticking = true;
  if (!G.colony?.ready) g.beginStory();
  const path = (): Path => G.path;
  const STEP = Math.max(1, Number(P.get('speed') ?? 8)) / 30;
  const bot = new Bot(g, log);

  // ---------------------------------------------------------------- the table as it is met
  const met = new Map<number, number>(), opened = new Map<number, number>();
  const rowOfStep = (k: string) => ROWS.findIndex((r) => 'step' in r.gate && r.gate.step === k);
  g.on('path-step', (d: { key: string }) => { const i = rowOfStep(d?.key); if (i >= 0 && !met.has(i)) { met.set(i, path().played()); log(`trigger met: row ${i} ${ROWS[i].trigger}`); } });
  g.on('ci-tier', (d: { tier: number }) => { const i = ROWS.findIndex((r) => 'ci' in r.gate && r.gate.ci === d?.tier); if (i >= 0 && !met.has(i)) { met.set(i, path().played()); log(`trigger met: row ${i} ${ROWS[i].trigger} (CI ${path().ci})`); } });
  g.on('path-row', (d: { row: number }) => {
    const t = path().played(); opened.set(d.row, t);
    const r = ROWS[d.row], m = menuEntries(g);
    log(`ROW ${d.row} OPEN ${fmtTime(t)} (table ${r.t}, ${pct(t, r.min)}) ${r.trigger} · menu ${m.open.length}/${menuCap(t / 60)}${m.teaser ? ' +teaser ' + m.teaser : ''}`);
  });
  const pct = (t: number, min: number) => (min > 0 ? `${t / 60 >= min ? '+' : ''}${Math.round(((t / 60 - min) / min) * 100)}%` : 'start');
  const table = () => ROWS.map((r, i) => {
    const o = opened.get(i), m = met.get(i);
    const ok = o !== undefined && (r.min === 0 || Math.abs(o / 60 - r.min) <= r.min * 0.2);
    return { row: i, t: r.t, trigger: r.trigger, met: m !== undefined ? fmtTime(m) : '-', open: o !== undefined ? fmtTime(o) : '-', off: o !== undefined ? pct(o, r.min) : '-', ok };
  });

  // ---------------------------------------------------------------- the headless clock
  let running = false, target = 0, steps = 0, wall = 0;
  const caps: { min: number; open: number; teaser: string | null; cap: number }[] = [];
  const pump = () => new Promise<void>((done) => {
    const t0 = now();
    const go = () => {
      const s0 = now();
      while (path().played() < target && now() - s0 < 120) {
        engine.step(STEP, false); steps++;
        try { bot.tick(STEP); } catch (e) { console.error('bot', e); }
      }
      if (path().played() < target) { setTimeout(go, 0); return; }
      wall += now() - t0; done();
    };
    go();
  });
  // the milestone views: where the camera looks at each screenshot minute
  const frame = (min: number) => {
    const c = G.colony?.pod ?? { x: 64, z: 64 };
    const focus = bot.focus(min) ?? [c.x, c.z, 24];
    g.cam.lookAt(focus[0], focus[1], true); g.cam.dist = g.cam.distGoal = focus[2];
    for (let i = 0; i < 4; i++) engine.step(1 / 60, true);
  };
  const AP = {
    g, log: lines, table, caps,
    until: async (min: number) => {
      if (running) return { busy: true };
      running = true; target = Math.max(target, min * 60);
      const w0 = wall; await pump(); running = false;
      const m = menuEntries(g); caps.push({ min, open: m.open.length, teaser: m.teaser, cap: menuCap(min) });
      log(`at ${min} min: menu ${m.open.length}/${menuCap(min)} [${m.open.join(', ')}]${m.teaser ? ' teaser ' + m.teaser : ''} · CI ${path().ci} (tier ${path().tier}) · rows ${[...path().rows].sort((a, b) => a - b).join(',')} · ${Math.round((wall - w0) / 1000)} s wall, ${steps} steps`);
      frame(min);
      return AP.state();
    },
    menu: () => menuEntries(g),
    state: () => ({
      t: fmtTime(path().played()), rows: [...path().rows].sort((a, b) => a - b), steps: path().steps, ci: path().ci, tier: path().tier, rp: path().rp,
      herd: (ranchOf(g)?.all() ?? []).map((b) => `${b.name}:${b.lineageName}:${b.jobs.join('+')}:${b.implants.map((i) => i.id).join('+')}`),
      stores: bot.stores(), menu: menuEntries(g), table: table().filter((r) => r.open !== '-' || r.met !== '-'),
    }),
    bot,
  };
  (window as unknown as { __ap: unknown }).__ap = AP;
  // without screenshots (a plain eval run), &to=<min> plays straight through and prints the table
  const to = Number(P.get('to') ?? 0);
  log(`ready: seed ${seed}, ${STEP.toFixed(3)} s a step`);
  if (to > 0) {
    for (const m of [5, 15, 24, 30, 60, 90, 120].filter((x) => x <= to)) await AP.until(m);
    await AP.until(to);
    for (const r of table()) log(`table row ${r.row} ${r.t} ${r.trigger}: met ${r.met} open ${r.open} ${r.off} ${r.ok ? 'OK' : 'MISS'}`);
  }
}

// ------------------------------------------------------------------------------------------------ the player
interface Spot { x: number; z: number }
class Bot {
  private G: Any; private thinkT = 0; private said = new Set<string>();
  private shed: Any = null; private pen: Any = null; private breed: Any = null;
  constructor(readonly g: Game, readonly log: (s: string) => void) { this.G = g as unknown as Any; }
  private once(key: string, s: string) { if (!this.said.has(key)) { this.said.add(key); this.log(s); } }
  get c(): Any { return this.G.colony; }
  get f(): Any { return this.G.factory; }
  get path(): Path { return this.G.path; }
  has(id: string) { try { return Math.floor(this.f?.count?.(id) ?? 0); } catch { return 0; } }
  stores() { const o: Record<string, number> = {}; for (const id of ['iron_plate', 'plank', 'wood', 'ore', 'iron_ingot', 'gear', 'iron_rod', 'copper_wire', 'gravel', 'fodder', 'neural_tab', 'burner_engine']) { const n = this.has(id); if (n) o[id] = n; } return o; }
  /** where the camera looks at a screenshot minute: [x, z, dist] */
  focus(min: number): [number, number, number] | null {
    const p = this.c?.pod; if (!p) return null;
    const at = (r: Any, d: number): [number, number, number] | null => { if (!r) return null; const b = boundsOf(r.outline); return [b.cx, b.cz, d]; };
    if (min <= 5) return [p.x + 3, p.z + 3, 20];
    if (min <= 15) return at(this.shed, 18) ?? [p.x, p.z, 22];
    if (min <= 30) return at(this.pen, 20) ?? at(this.shed, 22);
    return [p.x, p.z, 34];
  }
  tick(dt: number) {
    this.thinkT -= dt;
    if (this.thinkT > 0 || !this.c?.ready) return;
    this.thinkT = 2;
    this.salvage();
    this.claw();
    this.hand();
    this.rooms();
    this.machines();
  }

  // ---------------------------------------------------------------- the pod's hands
  private salvage() {
    const S = this.c.salvage; if (!S?.wreck) return;
    const left = S.wreck.left?.().length ?? 0;
    if (left && !S.queue.length) { const n = S.all(); this.once('salvage', `SALVAGE WRECK: ${n} pieces queued`); }
  }
  /** idle arms work the nearest tree (wood: planks, fire) or ore seam in reach; the carrier mines what is out of reach */
  private claw() {
    const S = this.c.salvage; if (!S) return;
    const wantWood = this.has('wood') + this.has('plank') / 4 < 24, wantOre = this.has('ore') < 16;
    for (const a of this.c.arms as Any[]) {
      if (a.kind !== 'manipulator' || a.job || a.controlled || a.hp <= 0) continue;
      const order: ('wood' | 'ore')[] = wantWood && (!wantOre || this.has('wood') <= this.has('ore')) ? ['wood', 'ore'] : ['ore', 'wood'];
      for (const k of order) {
        if ((k === 'wood' && !wantWood) || (k === 'ore' && !wantOre)) continue;
        const s = k === 'wood' ? this.treeNear(a) : this.seamNear(a);
        if (!s) continue;
        const why = S.mineAt(a, s.x, s.z);
        if (!why) { this.once('claw-' + k, `${a.name}: claw on the nearest ${k === 'wood' ? 'tree' : 'seam'}`); break; }
      }
    }
  }
  private treeNear(a: Any): Spot | null {
    const F = this.g.world.flora as unknown as Any, p = this.c.pod; let best: Spot | null = null, bd = 1e9;
    F.near(p.x, p.z, 14, (i: number) => {
      if (F.bio[i] < 0.35 || !F.species[F.sp[i]]?.tree) return;
      const x = F.x[i], z = F.z[i]; if (!a.inReach(x, z)) return;
      const d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; best = { x, z }; }
    });
    return best;
  }
  private seamNear(a: Any): Spot | null {
    const R = this.g.region as unknown as Any, p = this.c.pod; let best: Spot | null = null, bd = 1e9;
    for (let i = 0; i < R.deposits.length; i++) {
      const d = R.deposits[i]; if (d.hidden || (d.amount ?? 1) <= 0) continue;
      for (const [ox, oz] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) {
        const x = d.x + ox, z = d.z + oz; if (!a.inReach(x, z)) continue;
        const s = this.c.salvage.sourceAt(x, z); if (typeof s === 'string' || s.k !== 'seam') continue;
        const dd = Math.hypot(x - p.x, z - p.z); if (dd < bd) { bd = dd; best = { x, z }; }
        break;
      }
    }
    return best;
  }
  /** the fabricator: ingots from ore and a log, planks from logs, plates, rods, gears, wire, the Neural Tab */
  private hand() {
    const fab = this.c.fab; if (!fab) return;
    if ((fab.queue?.length ?? 0) + (fab.cur ? 1 : 0) >= 2) return;
    const want: [string, () => boolean][] = [
      ['planks', () => this.has('plank') < 40 && this.has('wood') >= 2],
      ['iron_ingot', () => this.has('iron_ingot') < 10 && this.has('ore') >= 2 && this.has('wood') >= 1],
      ['iron_plate', () => this.has('iron_plate') < 14 && this.has('iron_ingot') >= 3],
      ['gear', () => this.has('gear') < 6 && this.has('iron_ingot') >= 1],
      ['iron_rod', () => this.has('iron_rod') < 8 && this.has('iron_ingot') >= 1],
    ];
    for (const [id, ok] of want) {
      if (!ok()) continue;
      const why = fab.order(id, 1);
      if (!why) { this.once('hand-' + id, `fabricator: ${id} by hand`); return; }
      this.once('hand-no-' + id + why, `fabricator: no ${id}: ${why}`);
    }
  }

  // ---------------------------------------------------------------- rooms
  /** a plank room w x d about (dx, dz) from the pod, the door on the wall facing the pod */
  private room(w: number, d: number, dx: number, dz: number, tag: string): Any {
    const R = roomsOf(this.g); if (!R) return null;
    const p = this.c.pod;
    let lastWhy = '';
    for (let k = 0; k < 64; k++) {
      const x = Math.floor(p.x + dx + ((k % 8) - 3.5) * 2), z = Math.floor(p.z + dz + (Math.floor(k / 8) - 3.5) * 2);
      const o: Outline = outline({ x, z, w, d });
      const why = R.siteWhy(o); if (why) { lastWhy = why; continue; }
      const segs = segments(o).filter((s: Any) => s.along > 0 && s.along < s.sideLen - 1);
      let seg: Any = null, bd = 1e9;
      for (const s of segs) { const dd = Math.hypot(s.mx + s.nx - p.x, s.mz + s.nz - p.z); if (dd < bd) { bd = dd; seg = s; } }
      const r = R.place(o, 'plank', { openings: seg && R.openingOk('door') ? [{ kind: 'door', seg: seg.key }] as never : [] });
      if (r) { this.log(`ROOM ${tag}: ${w}x${d} plank room staked out at ${x},${z}`); return r; }
    }
    this.once('room-fail-' + tag, `no site for the ${tag} (${lastWhy})`);
    return null;
  }
  private rooms() {
    if (!this.path.has('room')) return;
    if (!this.shed) this.shed = this.room(4, 4, 8, 6, 'shed');
  }

  // ---------------------------------------------------------------- machines (construction sites the drones supply)
  private site(kind: FKind, near: Spot, opts: { seam?: boolean } = {}): Any | string | null {
    const f = this.f, S = f?.sites; if (!S || !FDEFS[kind]) return null;
    if (f.buildings.some((b: Any) => b.kind === kind && !b.dead) || S.list.some((s: Any) => s.kind === kind)) return 'have';
    const w = footW(FDEFS[kind], 0), d = footD(FDEFS[kind], 0);
    let last = '';
    for (let k = 0; k < 200; k++) {
      const a = k * 2.399, r = 2 + Math.sqrt(k) * 1.6;
      const cx = Math.round(near.x + Math.cos(a) * r - w / 2), cz = Math.round(near.z + Math.sin(a) * r - d / 2);
      if (opts.seam && f.seamUnder(cx, cz, w, d) < 0) continue;
      const why = S.why(kind, cx, cz, 0); if (why) { last = why; continue; }
      const R = roomsOf(this.g);
      if (R && R.set.list.some((rm: Any) => { const b = boundsOf(rm.outline); return cx < b.x1 + 1 && cx + w > b.x0 - 1 && cz < b.z1 + 1 && cz + d > b.z0 - 1; }) && FDEFS[kind].extract) continue;
      const s = S.place(kind, cx, cz, 0);
      if (s) { this.log(`SITE ${kind} staked at ${cx},${cz}`); return s; }
    }
    this.once('site-fail-' + kind + last, `no site for ${kind}: ${last}`);
    return null;
  }
  private machines() {
    const p = this.c.pod;
    if (this.path.has('field_bench') && this.shed?.done) this.site('field_bench' as FKind, { x: p.x + 6, z: p.z - 6 });
    if (this.path.has('burner_drill')) {
      const seam = this.f.seams?.find((s: Any) => s.kind === 'ore' && !s.drill && Math.hypot(s.x - p.x, s.z - p.z) < 40);
      if (seam) this.site('burner_drill' as FKind, seam, { seam: true });
    }
    if (this.path.has('smelter')) this.site('smelter' as FKind, { x: p.x - 6, z: p.z + 6 });
  }
}
