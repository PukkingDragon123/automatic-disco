// ?test=factory: the V9 2.6 electronics chain, laid beside the core and run on the real factory sim:
//   copper ore → Smelter → copper ingot → Constructor → copper wire ─┬→ Assembler (circuit, + Bakelite from the
//   sand → Smelter → glass ─────────────────────────────────────────┤   Refinery's coal + water)
//   coal + water → Refinery → Bakelite ─────────────────────────────┘→ Assembler (vacuum tube)
//   circuit + vacuum tube + 2 copper wire → Assembler → Cortex Chip (N2) → crate
// The heads hold EXACTLY the raw stuff one chip needs: crates of 3 copper ore and 2 coal, an Ammo Bin of 3 sand (a
// crate takes no bulk), and 1 can of water handed to the refinery (no crate takes a fluid). The wire
// is dealt out by two splitters so no machine gets enough for a second cycle (6 wire: 3 to the circuit assembler,
// 2 to the chip, 1 to the tube).
//   &headless  run 10 min of sim synchronously (no drawing), then check the ledger: one Cortex Chip exists; every
//              item consumed equals the recipe-tree sums for one chip exactly; placed + produced - consumed equals
//              what is left on the line for every item. Logs "FACTORY CHAIN PASS" / "FACTORY CHAIN FAIL"; the
//              result is window.__factoryQA.
//   &t=s       (drawn) run s sim seconds before the first frame (screenshots mid-chain); &dist, &yaw frame the camera;
//              window.__factoryLine.run(s) steps on, .labels() tags every machine and head with what it does and holds
//   &seed=5 &biome=meadow
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { BiomeKey } from '../world/region';
import type { Game } from '../game/game';
import type { Factory, FBuilding } from './factory';
import type { FKind } from './defs';
import { RECIPE, type Recipe } from './recipes';
import { ITEMS, type ItemId } from './items';
import { floatText, floatLayer } from '../ui/floatText';

type Piece = { k: FKind; x: number; z: number; r: number; tag?: string };
/** the line in local cells (+z is the flow; r 0 faces +z, 1 faces -x) */
const LINE: Piece[] = [
  // copper: crate → smelter → constructor → splitters
  { k: 'crate', x: 11, z: 0, r: 0, tag: 'cu' }, { k: 'smelter', x: 10, z: 1, r: 0, tag: 'S1' }, { k: 'constructor', x: 10, z: 3, r: 0, tag: 'K1' },
  { k: 'belt1', x: 11, z: 5, r: 0 }, { k: 'splitter', x: 11, z: 6, r: 0, tag: 'SP1' },
  { k: 'belt1', x: 10, z: 6, r: 1 }, { k: 'belt1', x: 9, z: 6, r: 0 }, { k: 'belt1', x: 9, z: 7, r: 0 }, { k: 'belt1', x: 9, z: 8, r: 0 },
  { k: 'splitter', x: 11, z: 7, r: 0, tag: 'SP2' },
  ...[8, 9, 10, 11, 12, 13, 14].map((z): Piece => ({ k: 'belt1', x: 11, z, r: 0 })),
  { k: 'belt1', x: 12, z: 7, r: 0 }, { k: 'belt1', x: 12, z: 8, r: 0 },
  // coal + water: crate → refinery → Bakelite to the circuit assembler
  { k: 'crate', x: 7, z: 3, r: 0, tag: 'coal' }, { k: 'refinery', x: 6, z: 4, r: 0, tag: 'R' },
  { k: 'belt1', x: 8, z: 7, r: 0 }, { k: 'belt1', x: 8, z: 8, r: 0 },
  // sand: crate → smelter → glass straight into the tube assembler
  { k: 'st_bin', x: 13, z: 6, r: 0, tag: 'sand' }, { k: 'smelter', x: 13, z: 7, r: 0, tag: 'S2' },
  // the assemblers
  { k: 'assembler', x: 8, z: 9, r: 0, tag: 'A1' }, { k: 'assembler', x: 12, z: 9, r: 0, tag: 'A2' },
  ...[12, 13, 14].map((z): Piece => ({ k: 'belt1', x: 10, z, r: 0 })), ...[12, 13, 14].map((z): Piece => ({ k: 'belt1', x: 12, z, r: 0 })),
  { k: 'assembler', x: 10, z: 15, r: 0, tag: 'A3' }, { k: 'crate', x: 11, z: 18, r: 0, tag: 'out' },
  // power
  { k: 'pole', x: 9, z: 4, r: 0, tag: 'P1' }, { k: 'pole', x: 13, z: 13, r: 0, tag: 'P2' },
];
const RECIPES_AT: Record<string, string> = { S1: 'copper_ingot', K1: 'copper_wire', S2: 'glass', R: 'plastic', A1: 'circuit', A2: 'vacuum_tube', A3: 'cortex_chip' };
/** what the heads hold: the raw stuff for exactly one chip */
const HEADS: Record<string, [ItemId, number][]> = { cu: [['copper_ore', 3]], sand: [['sand', 3]], coal: [['coal', 2], ['water', 1]] };
/** the machine each head feeds */
const FEEDS: Record<string, string> = { cu: 'S1', sand: 'S2', coal: 'R' };
const W = 16, D = 20;

/** the recipe tree for n of an item over the line's own recipes: cycles per recipe and the sums of their inputs */
export function recipeSums(goal: ItemId, n: number, recipes: Recipe[]) {
  const by = new Map<string, Recipe>(); for (const r of recipes) for (const k of Object.keys(r.out)) by.set(k, r);
  // consumers before producers: depth from the goal (longest path), so a part's demand is summed before it is made
  const depth = new Map<string, number>();
  const walk = (id: string, d: number) => { if ((depth.get(id) ?? -1) >= d) return; depth.set(id, d); const r = by.get(id); if (r) for (const k of Object.keys(r.in)) walk(k, d + 1); };
  walk(goal, 0);
  const need: Record<string, number> = { [goal]: n }, used: Record<string, number> = {}, cycles: Record<string, number> = {}, raw: Record<string, number> = {};
  for (const id of [...depth.keys()].sort((a, b) => depth.get(a)! - depth.get(b)!)) {
    const r = by.get(id), q = need[id] ?? 0;
    if (!r) { raw[id] = q; continue; }
    const c = Math.ceil(q / (r.out[id as ItemId] ?? 1)); cycles[r.id] = c;
    for (const [k, m] of Object.entries(r.in)) { need[k] = (need[k] ?? 0) + c * (m ?? 0); used[k] = (used[k] ?? 0) + c * (m ?? 0); }
  }
  return { cycles, used, raw };
}

/** every item on the line: machine buffers, stores, belts and splitters */
function onLine(bs: FBuilding[]) {
  const m: Record<string, number> = {};
  const add = (id: string, n: number) => { if (n > 1e-9) m[id] = (m[id] ?? 0) + n; };
  for (const b of bs) {
    for (const s of [b.inBuf, b.outBuf, b.store]) for (const [id, n] of s) add(id, n);
    for (const it of b.items) add(it.id, 1);
    for (const q of b.liftQ) add(q.id, 1);
  }
  return m;
}

/** find a spot near the core where every piece of the line (and its poles) fits */
function site(f: Factory, cx: number, cz: number): [number, number] | null {
  for (let rad = 7; rad <= 46; rad += 1.5) for (let a = 0; a < 24; a++) {
    const ang = (a / 24) * Math.PI * 2;
    const ox = Math.round(cx + Math.cos(ang) * rad - W / 2), oz = Math.round(cz + Math.sin(ang) * rad - D / 2);
    if (LINE.every((p) => !f.why(p.k, ox + p.x, oz + p.z, p.r, true))) return [ox, oz];
  }
  return null;
}

/** poles from a pole back to the core, each within the 10.5 m pole reach of the last */
function poleHome(f: Factory, from: FBuilding, core: { x: number; z: number }) {
  let px = from.x, pz = from.z;
  for (let k = 0; k < 12; k++) {
    const d = Math.hypot(core.x - px, core.z - pz);
    if (d < 9.5) return true;
    const s = Math.min(9, d - 4), tx = px + ((core.x - px) / d) * s, tz = pz + ((core.z - pz) / d) * s;
    let put: FBuilding | null = null;
    for (let rr = 0; rr <= 3 && !put; rr++) for (let j = -rr; j <= rr && !put; j++) for (let i = -rr; i <= rr && !put; i++) {
      const x = Math.floor(tx) + i, z = Math.floor(tz) + j;
      if (Math.hypot(x + 0.5 - px, z + 0.5 - pz) >= 10.3) continue;
      if (!f.why('pole', x, z, 0, true)) put = f.place('pole', x, z, 0, true);
    }
    if (!put) return false;
    px = put.x; pz = put.z;
  }
  return false;
}

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 5), biome = (P.get('biome') ?? 'meadow') as BiomeKey;
  try { localStorage.removeItem(`oddworld.colony.${seed}`); } catch { /* storage off */ }
  const { Game } = await import('../game/game');
  const g: Game = new Game(engine, input, { seed, biome, story: false });
  const f = g.factory, core = f.hive.core!;
  const at = site(f, core.x, core.z);
  if (!at) { console.error('FACTORY CHAIN FAIL: no room for the line near the core'); return; }
  const [ox, oz] = at;
  const tags: Record<string, FBuilding> = {};
  const line: FBuilding[] = [];
  for (const p of LINE) {
    const b = f.place(p.k, ox + p.x, oz + p.z, p.r, true);
    if (!b) { console.error(`FACTORY CHAIN FAIL: could not place ${p.k} at ${ox + p.x},${oz + p.z}: ${f.why(p.k, ox + p.x, oz + p.z, p.r, true)}`); return; }
    line.push(b); if (p.tag) tags[p.tag] = b;
  }
  const powered = poleHome(f, tags.P1, core);
  // every machine on its recipe, by hand (no retooling to what it is fed)
  for (const [tag, rid] of Object.entries(RECIPES_AT)) { const b = tags[tag]; f.setRecipe(b, RECIPE[rid]); b.auto = false; }
  // the heads: exactly the raw stuff for one chip
  const placed: Record<string, number> = {};
  for (const [tag, list] of Object.entries(HEADS)) for (const [id, n] of list) {
    const b = tags[tag];
    let got = f.give(b, id, n);
    // a head that will not hold it (a fluid in a crate) hands it to the machine it feeds
    if (got < n) { const next = FEEDS[tag] ? tags[FEEDS[tag]] : null; if (next) got += f.give(next, id, n - got); }
    placed[id] = (placed[id] ?? 0) + got;
  }

  // the ledger: every item the sim consumes (a machine's cycle starts) and produces (a cycle's end)
  const used: Record<string, number> = {}, made: Record<string, number> = {}, starts: Record<string, number> = {};
  const fx = f as unknown as { stat(B: Record<string, number>[], id: ItemId, n: number): void; useB: Record<string, number>[]; prodB: Record<string, number>[]; machineStep(b: FBuilding, dt: number): void; step(dt: number): void };
  const stat0 = fx.stat.bind(f), ms0 = fx.machineStep.bind(f);
  fx.stat = (B, id, n) => { if (B === fx.useB) used[id] = (used[id] ?? 0) + n; else if (B === fx.prodB) made[id] = (made[id] ?? 0) + n; stat0(B, id, n); };
  fx.machineStep = (b, dt) => { const was = b.running; ms0(b, dt); if (!was && b.running && b.recipe) starts[b.recipe.id] = (starts[b.recipe.id] ?? 0) + 1; };
  const lineRecipes = Object.values(RECIPES_AT).map((id) => RECIPE[id]);
  const want = recipeSums('cortex_chip', 1, lineRecipes);
  let doneAt = -1;
  const chips = () => onLine(line).cortex_chip ?? 0;
  const runFor = (s: number) => { for (let i = 0, n = Math.round(s * 20); i < n; i++) { fx.step(1 / 20); if (doneAt < 0 && chips() >= 1) doneAt = f.time; } };

  const report = () => {
    const left = onLine(line);
    const errs: string[] = [];
    const ids = new Set([...Object.keys(want.used), ...Object.keys(used), ...Object.keys(made), ...Object.keys(left), ...Object.keys(placed)]);
    for (const id of ids) {
      if ((used[id] ?? 0) !== (want.used[id] ?? 0)) errs.push(`consumed ${id} ${used[id] ?? 0} != recipe sum ${want.used[id] ?? 0}`);
      const bal = (placed[id] ?? 0) + (made[id] ?? 0) - (used[id] ?? 0);
      if (Math.abs(bal - (left[id] ?? 0)) > 1e-6) errs.push(`${id}: placed ${placed[id] ?? 0} + made ${made[id] ?? 0} - used ${used[id] ?? 0} = ${bal} but ${left[id] ?? 0} on the line`);
    }
    for (const [id, n] of Object.entries(want.raw)) if ((placed[id] ?? 0) !== n) errs.push(`placed ${id} ${placed[id] ?? 0} != ${n}`);
    for (const [rid, c] of Object.entries(want.cycles)) if ((starts[rid] ?? 0) !== c) errs.push(`${rid} ran ${starts[rid] ?? 0} cycles, the tree needs ${c}`);
    for (const rid of Object.keys(starts)) if (!(rid in want.cycles)) errs.push(`${rid} ran but is not in the tree`);
    if ((left.cortex_chip ?? 0) !== 1) errs.push(`${left.cortex_chip ?? 0} cortex chips`);
    if (line.some((b) => b.running)) errs.push('a machine is still mid-cycle');
    const res = { pass: errs.length === 0, errs, simSeconds: Math.round(f.time), chipAt: Math.round(doneAt * 10) / 10, powered, placed, consumed: used, recipeSums: want.used, produced: made, cycles: starts, treeCycles: want.cycles, leftOnLine: left, origin: at };
    (window as unknown as { __factoryQA: unknown }).__factoryQA = res;
    console.log(`FACTORY CHAIN ${res.pass ? 'PASS' : 'FAIL'} t=${res.simSeconds}s chip@${res.chipAt}s placed=${JSON.stringify(placed)} consumed=${JSON.stringify(used)} recipeSums=${JSON.stringify(want.used)} cycles=${JSON.stringify(starts)} left=${JSON.stringify(left)}${errs.length ? ' ERRORS: ' + errs.join('; ') : ''}`);
    return res;
  };
  /** (drawn) a tag over each machine (what goes in, what it makes, the cycles it has run) and over each head and the
   *  out crate (what they hold), so a screenshot reads as the chain; life in seconds */
  const labels = (life = 60) => {
    const nm = (id: string) => (ITEMS[id as ItemId]?.name ?? id).toUpperCase();
    const o = { life, rise: 0 };
    // the last set of tags goes (no stale counts), and so do the subtitles over the line
    (floatLayer(g) as unknown as { pops: unknown[] }).pops.length = 0;
    if (!document.getElementById('factory-qa-css')) { const st = document.createElement('style'); st.id = 'factory-qa-css'; st.textContent = '.sub7{display:none!important}'; document.head.append(st); }
    for (const [tag, rid] of Object.entries(RECIPES_AT)) {
      const b = tags[tag];
      floatText(g, b.x, b.y + (b.def.h ?? 2) + 0.7, b.z, `${b.def.name.toUpperCase()} > ${nm(rid)} x${starts[rid] ?? 0}`, rid === 'cortex_chip' ? 'good' : 'info', o);
    }
    for (const tag of ['cu', 'sand', 'coal', 'out']) {
      const b = tags[tag], m = onLine([b]);
      floatText(g, b.x, b.y + 1.5, b.z, `${tag === 'out' ? 'OUT' : 'HEAD'}: ${Object.entries(m).map(([k, n]) => `${n} ${nm(k)}`).join(', ') || 'empty'}`, tag === 'out' ? 'good' : 'ore', o);
    }
    return true;
  };
  const qa = { f, g, tags, line, report, labels, run: (s: number) => { runFor(s); return report(); } };
  (window as unknown as { __factoryLine: typeof qa }).__factoryLine = qa;

  if (P.has('headless')) {
    // &headless runs the ten minutes; &headless=N runs N seconds (to look at the line part-way)
    runFor(Number(P.get('headless')) || 600);
    report();
    return;
  }
  const t = Number(P.get('t') ?? 0);
  if (t > 0) runFor(t);
  engine.setScreen(g);
  g.cam.edgePan = false;
  // frame the line: from the heads (back) looking up the flow to the chip
  const mid = { x: ox + W / 2, z: oz + D / 2 + 1 };
  const frame = () => {
    // the game's camera follows the pod's core; the line is framed on its own
    g.cam.followFn(null);
    g.cam.lookAt(mid.x, mid.z, true);
    g.cam.distGoal = g.cam.dist = Number(P.get('dist') ?? 24);
    if (P.has('yaw')) g.cam.yaw = g.cam.yawGoal = (Number(P.get('yaw')) * Math.PI) / 180;
  };
  frame();
  setTimeout(frame, 300); setTimeout(frame, 1500);
  (window as unknown as { __factory: Factory }).__factory = f;
}
