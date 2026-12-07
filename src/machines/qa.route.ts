// ?test=machines: the MODELS v9 machines (src/game/V7.md "MODELS v9", tools/blender/models/*.py) at work in the game.
//   (default)  a finished brick workshop over a copper (or ore) seam near the core, a running line inside it:
//              Burner Drill (on the seam, coal in its firebox) → belt → Smelter → Constructor → Assembler → crate,
//              a pole inside wired home to the core; the buffers are primed so every machine works at once, and the
//              cutaway is pinned open (&nocut leaves the roof on)
//   &all       the gallery: every GLB_MACHINES kind near the core (the drills on seams), all forced to work
//   &t=s       sim seconds run before the first frame (default 12); &dist, &yaw (degrees, default -90: the flow runs
//              left to right) frame the camera; the subtitles are hidden (&subs keeps them)
// Logs "MACHINES <line|gallery>: <n>/<m> drawn from .glb" (once all are, or after 3 minutes) with each machine's status;
// window.__machines.status() gives the same (a machine the procedural geometry still draws is listed under
// `procedural`), .phases() each machine's work and part phase, .look(tag, dist) frames one machine ('D', 'S', 'K', 'A').
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { BiomeKey } from '../world/region';
import type { Game } from '../game/game';
import type { Factory, FBuilding } from '../factory/factory';
import type { FKind } from '../factory/defs';
import type { Room } from '../rooms/rooms';
import type { GlbMachineBatch } from '../factory/glbMachines';
import { GLB_MACHINES } from '../factory/glbMachines';
import { RECIPE } from '../factory/recipes';
import type { ItemId } from '../factory/items';
import { outline, segments } from '../rooms/grid';
import { SHELL_MATS } from '../rooms/materials';

type Piece = { k: FKind; x: number; z: number; tag?: string };
/** the line in room cells (every piece faces +z, the flow); the room is RW x RD cells */
const RW = 9, RD = 13;
const LINE: Piece[] = [
  { k: 'burner_drill', x: 3, z: 1, tag: 'D' }, { k: 'belt1', x: 4, z: 3 },
  { k: 'smelter', x: 3, z: 4, tag: 'S' }, { k: 'constructor', x: 3, z: 6, tag: 'K' },
  { k: 'assembler', x: 3, z: 8, tag: 'A' }, { k: 'crate', x: 4, z: 11, tag: 'out' },
  { k: 'pole', x: 1, z: 7, tag: 'P' },
];
/** recipes and primed buffers by what the seam gives */
const PLAN: Record<string, { S: string; K: string; A: string; prime: Record<string, [ItemId, number][]> }> = {
  ore: { S: 'iron_ingot', K: 'iron_plate', A: 'reinforced_plate', prime: { D: [['coal', 8]], S: [['ore', 6]], K: [['iron_ingot', 9]], A: [['iron_plate', 8], ['screw', 40]] } },
  copper_ore: { S: 'copper_ingot', K: 'copper_wire', A: 'report', prime: { D: [['coal', 8]], S: [['copper_ore', 6]], K: [['copper_ingot', 6]], A: [['copper_wire', 6], ['iron_plate', 6]] } },
};

type FX = { step(dt: number): void; render: { glb: Map<string, GlbMachineBatch> } };

/** every flora plant inside a rect (plus a pad) is felled: the workshop's ground is cleared as a builder would */
function fell(g: Game, x: number, z: number, w: number, d: number, pad: number) {
  const F = g.world.flora, cut: number[] = [];
  F.near(x + w / 2, z + d / 2, Math.hypot(w, d) / 2 + pad, (i) => { if (F.x[i] > x - pad && F.x[i] < x + w + pad && F.z[i] > z - pad && F.z[i] < z + d + pad) cut.push(i); });
  for (const i of cut) F.remove(i);
}

/** poles from a pole back to the core, each within the pole reach of the last (as src/factory/qa.route.ts) */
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

/** the whole bill delivered and laid: a finished room */
function finish(r: Room) {
  for (const [id, n] of Object.entries(r.shell.need)) { const k = Math.ceil(n - 1e-6) - (r.shell.got[id] ?? 0); if (k > 0) r.shell.deliver(id, k); }
  r.shell.laid = r.shell.cap();
}

/** which machines a .glb draws, and each one's status */
function statusOf(f: Factory, list: FBuilding[]) {
  const drawn = new Set<FBuilding>();
  for (const gb of (f as unknown as FX).render.glb.values()) for (const b of gb.list) drawn.add(b);
  const machines = list.filter((b) => GLB_MACHINES[b.kind]);
  return {
    glb: machines.filter((b) => drawn.has(b)).length, of: machines.length,
    procedural: machines.filter((b) => !drawn.has(b)).map((b) => b.kind),
    status: Object.fromEntries(machines.map((b) => [b.kind, b.status])),
  };
}

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 5), biome = (P.get('biome') ?? 'meadow') as BiomeKey;
  try { localStorage.removeItem(`oddworld.colony.${seed}`); } catch { /* storage off */ }
  const { Game } = await import('../game/game');
  const { roomsOf } = await import('../rooms/system');
  const g: Game = new Game(engine, input, { seed, biome, story: false });
  const f = g.factory, core = f.hive.core!, sys = roomsOf(g);
  const fx = f as unknown as FX;
  const list: FBuilding[] = [];
  let mid = { x: core.x, z: core.z }, room: Room | null = null, tags: Record<string, FBuilding> = {};

  if (P.has('all')) {
    // the gallery: a 4-wide grid of every kind on free ground near the core, the drills over the nearest seams
    const kinds = Object.keys(GLB_MACHINES) as FKind[], grid = kinds.filter((k) => k !== 'burner_drill' && k !== 'miner1');
    const S = 5, cols = 4, rows = Math.ceil(grid.length / cols);
    let at: [number, number] | null = null;
    for (let rad = 8; rad <= 60 && !at; rad += 2) for (let a = 0; a < 24 && !at; a++) {
      const ox = Math.round(core.x + Math.cos(a / 24 * Math.PI * 2) * rad - (cols * S) / 2), oz = Math.round(core.z + Math.sin(a / 24 * Math.PI * 2) * rad - (rows * S) / 2);
      fell(g, ox, oz, cols * S, rows * S, 1);
      if (grid.every((k, i) => !f.why(k, ox + (i % cols) * S, oz + Math.floor(i / cols) * S, 0, true))) at = [ox, oz];
    }
    if (!at) { console.error('MACHINES gallery FAIL: no ground for the gallery'); return; }
    grid.forEach((k, i) => { const b = f.place(k, at![0] + (i % cols) * S, at![1] + Math.floor(i / cols) * S, 0, true); if (b) list.push(b); });
    for (const k of ['burner_drill', 'miner1'] as FKind[]) {
      const s = [...f.seams].filter((q) => !q.drill).sort((p, q) => Math.hypot(p.x - core.x, p.z - core.z) - Math.hypot(q.x - core.x, q.z - core.z));
      let b: FBuilding | null = null;
      for (const q of s) { for (let j = -2; j <= 1 && !b; j++) for (let i = -2; i <= 1 && !b; i++) b = f.place(k, Math.floor(q.x) + i, Math.floor(q.z) + j, 0, true); if (b) break; }
      if (b) list.push(b); else console.warn(`MACHINES gallery: no seam took a ${k}`);
    }
    mid = { x: at[0] + (cols * S) / 2 - 1, z: at[1] + (rows * S) / 2 - 1 };
    // every one of them works (its status forced after each sim step): the parts move, the lamps glow
    const step0 = fx.step.bind(f);
    fx.step = (dt) => { step0(dt); for (const b of list) { b.status = 'working'; b.running = true; } };
  } else {
    if (!sys) { console.error('MACHINES line FAIL: the rooms system was not installed'); return; }
    // a site: a workshop over a seam (ore first, then copper), the drill's footprint on the seam, every piece placeable
    // (a seam the factory's survey found first: a region deposit stands its rock mound over the drill)
    const cost = (s: { x: number; z: number; dep: number }) => (s.dep < 0 ? 0 : 60) + Math.hypot(s.x - core.x, s.z - core.z);
    const seams = [...f.seams].filter((s) => !s.drill && PLAN[s.item]).sort((p, q) => cost(p) - cost(q));
    const why: Record<string, number> = {};
    let site: { x: number; z: number; item: string } | null = null;
    for (const s of seams) {
      for (let dz = -1; dz <= 1 && !site; dz++) for (let dx = -1; dx <= 1 && !site; dx++) {
        const x = Math.floor(s.x) - 4 + dx, z = Math.floor(s.z) - 2 + dz, o = outline({ x, z, w: RW, d: RD });
        fell(g, x, z, RW, RD, 1.5);
        const no = sys.siteWhy(o) ?? LINE.map((p) => f.why(p.k, x + p.x, z + p.z, 0, true)).find((w) => w);
        if (no) why[no] = (why[no] ?? 0) + 1; else site = { x, z, item: s.item };
      }
      if (site) break;
    }
    if (!site) { console.error('MACHINES line FAIL: no seam with room for a workshop: ' + JSON.stringify(why)); return; }
    const { x: ox, z: oz } = site, plan = PLAN[site.item];
    room = sys.place(outline({ x: ox, z: oz, w: RW, d: RD }), 'brick', { floor: 'brick' });
    if (!room) { console.error('MACHINES line FAIL: the workshop would not go down'); return; }
    room.addOpening('door', ox + 7.5, oz + RD);
    for (const sg of segments(room.outline)) if (sg.nx !== 0 && !sg.corner0 && !sg.corner1 && Math.abs(sg.mz - (oz + RD / 2)) < 3 && Math.abs(sg.mz - (oz + RD / 2)) > 1) room.addOpeningOn('window', sg.key);
    finish(room);
    for (const p of LINE) {
      const b = f.place(p.k, ox + p.x, oz + p.z, 0, true);
      if (!b) { console.error(`MACHINES line FAIL: could not place ${p.k}: ${f.why(p.k, ox + p.x, oz + p.z, 0, true)}`); return; }
      list.push(b); if (p.tag) tags[p.tag] = b;
    }
    const powered = poleHome(f, tags.P, core);
    for (const t of ['S', 'K', 'A'] as const) { f.setRecipe(tags[t], RECIPE[plan[t]]); tags[t].auto = false; }
    for (const [t, items] of Object.entries(plan.prime)) for (const [id, n] of items) f.give(tags[t], id, n);
    if (P.has('nocut')) sys.cutaway(room.id, false); else sys.cutaway(room.id, true);
    // (the line sits right of the top-left panel: the view looks a little up the flow and across)
    mid = { x: ox + RW / 2 - 0.5, z: oz + RD / 2 - 1.2 };
    console.log(`MACHINES line: a ${SHELL_MATS[room.mat].name.toLowerCase()} workshop ${room.label()} at ${ox},${oz} over a ${site.item} seam, ${room.shell.stageName()}; powered ${powered}`);
  }

  // run on (the belts carry, the cycles turn), then show it
  const t = Number(P.get('t') ?? 12);
  for (let i = 0, n = Math.round(t * 20); i < n; i++) fx.step(1 / 20);
  engine.setScreen(g);
  g.cam.edgePan = false;
  const frame = () => {
    g.cam.followFn(null);
    g.cam.lookAt(mid.x, mid.z, true);
    g.cam.distGoal = g.cam.dist = Number(P.get('dist') ?? (P.has('all') ? 30 : 18));
    g.cam.yaw = g.cam.yawGoal = (Number(P.get('yaw') ?? -90) * Math.PI) / 180;
  };
  if (!P.has('subs') && !document.getElementById('machines-qa-css')) { const st = document.createElement('style'); st.id = 'machines-qa-css'; st.textContent = '.sub7{display:none!important}'; document.head.append(st); }
  frame(); setTimeout(frame, 300); setTimeout(frame, 1500);
  const status = () => statusOf(f, list);
  // the .glb files load on their own: report once every machine is drawn from one (or after 3 minutes)
  const t0 = performance.now();
  const report = () => {
    const s = status();
    if (s.glb < s.of && performance.now() - t0 < 180000) { setTimeout(report, 500); return; }
    console.log(`MACHINES ${P.has('all') ? 'gallery' : 'line'}: ${s.glb}/${s.of} drawn from .glb after ${((performance.now() - t0) / 1000).toFixed(1)} s${s.procedural.length ? ' (procedural: ' + s.procedural.join(', ') + ')' : ''} status ${JSON.stringify(s.status)}`);
  };
  report();
  /** each machine's work (0..1) and part phase: the phase climbing while work is 1 is what moves the .glb parts */
  const phases = () => list.filter((b) => GLB_MACHINES[b.kind]).map((b) => `${b.kind} ${b.work.toFixed(2)} ${b.phase.toFixed(2)}`).join('; ');
  const look = (tag: string, d = 8) => { const b = tags[tag] ?? list.find((q) => q.kind === tag); if (!b) return false; mid = { x: b.x, z: b.z }; frame(); g.cam.distGoal = g.cam.dist = d; return true; };
  (window as unknown as { __machines: unknown }).__machines = { f, g, tags, room, list, status, phases, look };
}
