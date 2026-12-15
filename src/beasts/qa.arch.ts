// ?test=archetypes (src/archetypes/qa.route.ts opens it): the ten archetypes of V9 2.3 in the real game.
//   (default)        the gallery: the ten as tame ranch beasts in two rows beside the pod, each labelled with its name, the
//                    job its body is given (the job assignment's own pick, checked against the table) and its episode
//   &eval=rogue      the ranch yard (beasts/qa.game.ts ranchScene: a Pen, a Breeding Pen, a lab room with machines, the
//                    Shearing Post, a Cage Trap) with crates of plates in the yard and all ten living there; then
//                    __aq.rogue(id) forces one beast's stress to the top (its alert a minute old), lets the model start
//                    the episode, waits until the episode has done its thing (the room fouled, a machine unbolted, a
//                    crate knocked over, a wall dug under or burst, the fleece burst, the door webbed, plates eaten,
//                    blows or bites landed), ends it through the model and logs the catharsis (stress 30, 4 min immune);
//                    __aq.rogueAll() all ten in turn, the table on screen; __aq.episode(id) starts one and resolves at its
//                    moment (for a screenshot); __aq.alert(id) the pre-alert card (the real climb past 80)
//   &eval=reach      the splice paths (beasts/paths.ts: bred for real) and which archetypes each CI tier reaches, logged
//                    and on screen
// window.__aq drives the checks from {eval} steps.
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import type { ItemId } from '../factory/items';
import { TITAN_BUILD } from '../life/titans';
import { ARCHETYPES, ARCHETYPE, archetypeGenome, type Archetype } from './archetypes';
import { JOB } from './jobs';
import { body } from './beast';
import { thresholds } from './stress';
import { findYard, ranchScene } from './qa.game';
import { allPaths, reachableAt } from './paths';
import { BIOME_TABLE, openSpecies } from './biomes';
import { speciesName } from './species';
import { ranchOf, type Rt, type Ranch } from './ranch';
import { rogueLabel } from './rogue';
import { roomsOf } from '../rooms/system';
import { onFrame } from '../ui/kit/juice';
import { cardCSS, ico, t16, JOB_ICON } from '../ui/lab7/cards';

/** what each episode does that the eval waits for (rogue.ts tallies it on the run) */
const SIGN: Record<string, string[]> = {
  foul: ['room fouled'], wreck: ['machine unbolted'], stampede: ['crates knocked over'], undermine: ['wall undermined'],
  squeal: ['fleece burst'], web: ['door webbed'], burst: ['wall burst'], eatCrates: ['plates eaten'], berserk: ['blows'], hunt: ['bites'],
};
/** the order the eval runs them in (the wall breakers last, so the pen stands for the others) */
const ORDER = ['puffram', 'snapjack', 'bulwark', 'gravelmaw', 'longstride', 'dungbull', 'fourhand', 'loomback', 'burrowsnout', 'tankfrog'];

export async function runArchetypes(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 11);
  TITAN_BUILD.mode = 'sync';
  const { Game } = await import('../game/game');
  try { localStorage.removeItem(`oddworld.colony.${seed}`); } catch { /* storage off */ }
  const g = new Game(engine, input, { seed, biome: 'meadow', story: false });
  engine.setScreen(g);
  g.cam.edgePan = false;
  const R = ranchOf(g)!;
  const look = (x: number, z: number, d = 22, yaw = 200) => { g.cam.lookAt(x, z, true); g.cam.dist = g.cam.distGoal = d; g.cam.yaw = g.cam.yawGoal = (yaw * Math.PI) / 180; };
  // screenshot hygiene: no subtitles, no stores coach; Teo's storm scene (story/teo.ts starts it once a beast hauls)
  // stays off the stage so it does not take the camera mid-episode
  const clean = () => { if (!document.getElementById('aq-css')) { const st = document.createElement('style'); st.id = 'aq-css'; st.textContent = '.sub7,.inv-coach,.inv-coach-ring,.inv-coach-arrow{display:none!important}'; document.head.append(st); } };
  clean();
  // the whole region in view (as the other QA routes have it): a wild beast at the trap is not lost in the fog
  g.vision.revealAll = true; g.vision.update(0, true);
  // the afternoon held and the sky clear (a long run at 6x would otherwise reach dusk, in the rain)
  g.world.dayLen = 1e9;
  let dt0 = 0;
  let wx = false, st = false;
  onFrame(() => {
    // the climate is the details' (details.ts): the weather forced clear, and the passing showers held off
    const G = g as unknown as { director?: { done?: Set<string> }; details?: { climate?: { force(s: null, w: 'clear'): void }; setRain(a: number | null): void } };
    if (!st && G.director?.done) { G.director.done.add('fallen'); st = true; }
    if (!wx && G.details?.climate) { G.details.climate.force(null, 'clear'); G.details.setRain(0); wx = true; }
    return !(st && wx) && ++dt0 < 600;
  });
  const ev = P.get('eval');
  const Q: Record<string, unknown> = { g, R, look };
  (window as unknown as { __aq: typeof Q }).__aq = Q;
  if (ev === 'rogue') Object.assign(Q, rogueEval(g, R, look));
  else if (ev === 'reach') Object.assign(Q, { reach: () => reachEval() });
  else Object.assign(Q, gallery(g, R, look));
}

// ------------------------------------------------------------------------------------------------ the gallery
function gallery(g: Game, R: Ranch, look: (x: number, z: number, d?: number, yaw?: number) => void) {
  const [ax, az] = findYard(g, 26, 16);
  const F = g.world.flora, cut: number[] = [];
  F.near(ax + 12, az + 8, 20, (i) => { if (F.x[i] >= ax - 3 && F.x[i] <= ax + 28 && F.z[i] >= az - 3 && F.z[i] <= az + 19) cut.push(i); });
  for (const i of cut) F.remove(i);
  const rows: { a: Archetype; rt: Rt; front: boolean }[] = [];
  // two rows by body size (the five big ones behind, the five small in front), each spaced by its neighbours' sizes
  // so no body overlaps the next and every label has its own room; all ten turned three-quarters to the camera
  const made = ARCHETYPES.map((a, i) => ({ a, rt: R.addBeast(archetypeGenome(a, 3 + i), ax + 3, az + 4, { implants: a.implants }) }))
    .filter((q): q is { a: Archetype; rt: Rt } => !!q.rt?.c).sort((p, q) => q.rt.c!.size - p.rt.c!.size);
  [made.slice(0, 5), made.slice(5)].forEach((row, ri) => {
    const xs: number[] = [0];
    for (let i = 1; i < row.length; i++) xs.push(xs[i - 1] + Math.max(4, 0.6 * (row[i - 1].rt.c!.size + row[i].rt.c!.size) + 2));
    const w = xs[xs.length - 1];
    row.forEach(({ a, rt }, i) => {
      const c = rt.c!, x = ax + 13 - w / 2 + xs[i], z = az + (ri ? 4 : 12);
      c.x = x; c.z = z; c.y = g.world.surfaceY(x, z); c.mesh.position.set(c.x, c.y, c.z);
      // stood for the camera: the ranch leaves a 'led' beast alone (no wander, no work)
      R.setAct(rt, 'led'); c.yaw = -2.0; c.mind = 'idle'; c.order = { kind: 'hold', x, z };
      rows.push({ a, rt, front: ri === 1 });
    });
  });
  cardCSS();
  // the gallery is a line-up: the corner gauges and the minimap step aside so every label reads (the bar stays)
  if (!document.getElementById('aq-gal-css')) { const st = document.createElement('style'); st.id = 'aq-gal-css'; st.textContent = '.h7-corner,.h7-mini,.h7-tcard{display:none!important}'; document.head.append(st); }
  if (!document.getElementById('aq-lab-css')) {
    const st = document.createElement('style'); st.id = 'aq-lab-css';
    st.textContent = `
.aq-lab { position: fixed; z-index: 20; transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 4px 8px 5px; background: linear-gradient(rgba(30,32,26,.92), rgba(14,15,12,.92)); box-shadow: inset 0 0 0 1px #4a4a3a, 0 0 0 2px #08090c; pointer-events: none; white-space: nowrap; }
.aq-lab .nm { color: #ffc560; }
.aq-lab .jb { display: flex; align-items: center; gap: 4px; }
.aq-lab .jb .k7-t16 { font-size: 16px; line-height: 16px; }
.aq-lab .rg { font: 11px 'OW Num', monospace; color: #ff9a7a; }
.aq-lab.bad { box-shadow: inset 0 0 0 1px #ff4a2a, 0 0 0 2px #08090c; }`;
    document.head.append(st);
  }
  const labs = rows.map(({ a, rt }) => {
    const b = rt.b, j = b.jobs[0] ?? null, el = document.createElement('div'); el.className = 'aq-lab' + (j === a.job ? '' : ' bad');
    const jb = document.createElement('div'); jb.className = 'jb';
    jb.append(j ? ico(JOB_ICON[j], 16) : ico('lock', 16), t16(j ? `${JOB[j].name} · N${JOB[j].tier}` : 'NO JOB'));
    const rg = document.createElement('span'); rg.className = 'rg'; rg.textContent = `ROGUE: ${rogueLabel(JOB[a.job].rogue.kind)}`;
    el.append(t16(a.name.toUpperCase(), 'nm'), jb, rg);
    document.body.append(el);
    const front = rows.find((q) => q.rt === rt)!.front;
    return { el, rt, front, x: 0, y: 0, vis: false, tier: 0, sx: 0 };
  });
  const v = new THREE.Vector3();
  // the back row's labels over their heads, the front row's under their feet (between the rows and the camera)
  const QP = new URLSearchParams(location.search), yaw = Number(QP.get('yaw') ?? 188);
  const cs = Math.cos((yaw * Math.PI) / 180), sn = Math.sin((yaw * Math.PI) / 180);
  /** a label's screen box at tier t (0: against its beast; each tier a label's height further out) */
  const box = (L: (typeof labs)[number], t: number, sx = 0): [number, number, number, number] => {
    const w = L.el.offsetWidth, h = L.el.offsetHeight, step = h + 6, x0 = L.x - w / 2 + sx;
    const y0 = L.front ? L.y + 8 + t * step : L.y - h - t * step;
    return [x0, y0, x0 + w, y0 + h];
  };
  // each label takes the nearest slot whose screen box is clear of every label already placed: its own place, then half
  // a label, one or a label and a half to either side, then a tier further out (up over the back row, down under the front row), so a close row
  // spreads sideways before it stacks into the bar
  onFrame(() => {
    for (const L of labs) {
      const c = L.rt.c; if (!c) { L.vis = false; continue; }
      if (L.front) v.set(c.x + sn * c.size * 0.7, c.y, c.z + cs * c.size * 0.7); else v.set(c.x, c.y + c.size * 1.05 + 0.5, c.z);
      v.project(g.cam.cam);
      L.vis = v.z < 1; L.x = Math.round((v.x + 1) / 2 * innerWidth); L.y = Math.round((1 - v.y) / 2 * innerHeight);
    }
    const placed: [number, number, number, number][] = [];
    for (const front of [false, true]) for (const L of labs.filter((q) => q.front === front && q.vis).sort((p, q) => p.x - q.x)) {
      const hit = (b: [number, number, number, number]) => placed.some((q) => b[0] < q[2] + 6 && b[2] > q[0] - 6 && b[1] < q[3] + 4 && b[3] > q[1] - 4);
      const half = L.el.offsetWidth / 2 + 6;
      let best: [number, number] = [4, 0];
      // (as far as a label and a half to either side before a tier out: a deep stack under the front row runs into the bar)
      find: for (let t = 0; t < 5; t++) for (const sx of [0, half, -half, half * 2, -half * 2, half * 3, -half * 3]) if (!hit(box(L, t, sx))) { best = [t, sx]; break find; }
      [L.tier, L.sx] = best; placed.push(box(L, L.tier, L.sx));
    }
    // the grass trodden down where each one stands, so the small ones are not lost in it
    for (const { rt } of rows) { const c = rt.c; if (c) F.field.push(c.x, c.z, c.size * 0.7 + 0.9, 1); }
    for (const L of labs) {
      const el = L.el, step = el.offsetHeight + 6;
      el.style.display = L.vis ? '' : 'none';
      el.style.transform = L.front ? `translate(calc(-50% + ${L.sx}px), ${8 + L.tier * step}px)` : `translate(calc(-50% + ${L.sx}px), calc(-100% - ${L.tier * step}px))`;
      el.style.left = `${L.x}px`; el.style.top = `${L.y}px`;
    }
    return true;
  });
  look(ax + 13, az + 8, Number(QP.get('dist') ?? 26), yaw);
  /** every body's full model has landed (the real models build after load; until then a 3-vertex stand-in) */
  const ready = () => rows.every(({ rt }) => (rt.c!.mesh.geometry.index?.count ?? 0) > 3);
  /** frame the line-up: the aim (within 8 m of the line-up's middle) and the distance (9-60 m) moved until every body
   *  and label fills the view inside the margins, clear of the bar; a point behind the lens is not framed (it projects
   *  mirrored), so a run of bad frames cannot walk the camera off the yard. Resolves with the distance. */
  const fit = () => new Promise<number>((res) => {
    const f = { x: -sn, z: -cs }, rt0 = { x: cs, z: -sn };   // forward on the ground, and screen-right
    const cx = ax + 13, cz = az + 8;
    let d = 22, ox = 0, oz = 0, wait = 0, n = 0;
    const bar = (document.querySelector('.b8') as HTMLElement | null)?.getBoundingClientRect().top ?? innerHeight - 130;
    // the labels are framed where they are placed (the slots spread sideways first, so the stack stays shallow)
    const X0 = 36, X1 = innerWidth - 36, Y0 = 36, Y1 = bar - 12;
    look(cx, cz, d, yaw);
    onFrame(() => {
      if (++wait < 4) return true;
      wait = 0;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, seen = 0, all = 0;
      const add = (x: number, y: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
      for (const L of labs) { if (!L.vis) continue; const r = box(L, L.tier, L.sx); add(r[0], r[1]); add(r[2], r[3]); }
      for (const { rt } of rows) {
        const c = rt.c!, r = c.size * 0.8 + 0.3;
        for (const [px, py, pz] of [[c.x - r, c.y, c.z], [c.x + r, c.y, c.z], [c.x, c.y, c.z - r], [c.x, c.y, c.z + r], [c.x, c.y + c.size, c.z]]) {
          all++; v.set(px, py, pz).project(g.cam.cam); if (v.z >= 1) continue;
          seen++; add((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight);
        }
      }
      if (++n > 30) { res(Math.round(d * 10) / 10); return false; }
      if (seen < all) { ox *= 0.5; oz *= 0.5; d = Math.min(60, d * 1.15); look(cx + ox, cz + oz, d, yaw); return true; }
      const uw = X1 - X0, uh = Y1 - Y0, fill = Math.max((x1 - x0) / uw, (y1 - y0) / uh);
      if (x0 >= X0 && x1 <= X1 && y0 >= Y0 && y1 <= Y1 && fill > 0.86) { res(Math.round(d * 10) / 10); return false; }
      const k = d * 0.0016, dx = (x0 + x1) / 2 - (X0 + X1) / 2, dy = (y0 + y1) / 2 - (Y0 + Y1) / 2;
      ox += rt0.x * dx * k - f.x * dy * k * 1.3; oz += rt0.z * dx * k - f.z * dy * k * 1.3;
      const o = Math.hypot(ox, oz); if (o > 8) { ox *= 8 / o; oz *= 8 / o; }
      d = Math.min(60, Math.max(9, d * Math.min(1.25, Math.max(0.85, fill / 0.92))));
      look(cx + ox, cz + oz, d, yaw);
      return true;
    });
  });
  const jobs = rows.map(({ a, rt }) => `${a.id}:${rt.b.jobs[0] ?? 'none'}${rt.b.jobs[0] === a.job ? '' : ` (table ${a.job})`}`);
  console.log(`AQ gallery ${rows.length}/10 ${jobs.join(' ')}`);
  /** what each body draws now: its near model or the far level of detail (index counts), and if it is on screen */
  const lod = () => rows.map(({ a, rt }) => { const c = rt.c!, m = (c.sp as unknown as { model?: { geo: THREE.BufferGeometry; far?: { geo: THREE.BufferGeometry } } }).model; const gi = c.mesh.geometry.index?.count ?? 0; return `${a.id}:${c.mesh.visible ? 'vis' : 'hid'} ${m?.far && c.mesh.geometry === m.far.geo ? 'FAR' : 'near'} ${gi}/${m?.geo.index?.count ?? 0}`; }).join(' ');
  return { jobs: () => jobs, all: rows.length, ok: rows.every(({ a, rt }) => rt.b.jobs[0] === a.job), lod, ready, fit, mid: [ax + 13, az + 8] };
}

// ------------------------------------------------------------------------------------------------ the splice paths
function reachEval() {
  const paths = allPaths({ n: 1000 });
  const lines = paths.map((p) => `${p.ok ? 'OK  ' : 'FAIL'} ${p.line}`);
  const tiers = [0, 1, 2, 3, 4].map((t) => `CI ${t} (${BIOME_TABLE.filter((b) => b.ci <= t).map((b) => b.name).join(', ')}; ${openSpecies(t).map(speciesName).join(', ')}): ${reachableAt(t).map((id) => ARCHETYPE[id].name).join(', ') || 'none'}`);
  for (const l of lines) console.log('AQ ' + l);
  for (const l of tiers) console.log('AQ ' + l);
  const box = document.createElement('div'); box.className = 'k7-t16';
  Object.assign(box.style, { position: 'fixed', left: '16px', right: '16px', top: '16px', zIndex: '90', background: 'rgba(10,12,10,.93)', padding: '10px 14px', border: '2px solid #ffc560', whiteSpace: 'pre-wrap', lineHeight: '19px', fontSize: '16px' });
  box.textContent = `EVAL: EVERY ARCHETYPE BY A SPLICE PATH FROM THE SPECIES OPEN AT ITS TIER (bred for real, ${paths[0]?.steps[0]?.n ?? 0} births a generation)\n\n${lines.join('\n')}\n\nREACHABLE BY TIER\n${tiers.join('\n')}`;
  document.body.append(box);
  return { ok: paths.every((p) => p.ok), n: paths.length, at4: reachableAt(4).length };
}

// ------------------------------------------------------------------------------------------------ the rogue episodes
function rogueEval(g: Game, R: Ranch, look: (x: number, z: number, d?: number, yaw?: number) => void) {
  const S = ranchScene(g), f = g.factory, sys = roomsOf(g)!;
  const pen = S.rooms.pen !== null ? sys.set.byId(S.rooms.pen) : null, lab = S.rooms.lab !== null ? sys.set.byId(S.rooms.lab) : null;
  // the other five archetypes into the Pen (the scene has the Dungbull, Fourhand, Bulwark, Puffram and Longstride)
  const by: Record<string, Rt | null> = { dungbull: S.beasts.dung, fourhand: S.beasts.four, bulwark: S.beasts.bul, puffram: S.beasts.puff, longstride: S.beasts.stride };
  for (const id of ['burrowsnout', 'loomback', 'tankfrog', 'gravelmaw', 'snapjack']) {
    const a = ARCHETYPE[id], [x, z] = pen ? R.spotIn(pen) : [S.at[0] + 5, S.at[1] + 10];
    by[id] = R.addBeast(archetypeGenome(a, 3 + id.length), x, z, { home: pen?.id ?? null, implants: a.implants });
  }
  // two crates of plates in the yard beside the Pen (the stampede's and the gravelmaw's)
  const crates: unknown[] = [];
  const st = (g as unknown as { storage?: import('../inv/storage').Storage }).storage;
  const px = S.post?.x ?? S.at[0] + 6, pz = S.post?.z ?? S.at[1] + 8;
  for (const [dx, dz] of [[4, 0], [6, 1], [4, 3], [7, -2], [2, 3], [8, 2]]) {
    if (crates.length >= 2) break;
    const b = f.place('crate' as never, Math.round(px + dx), Math.round(pz + dz), 0, true); if (!b) continue;
    b.rise = 1;
    const k = st?.containers.find((q) => q.b === (b as unknown)) ?? null;
    k?.insert('iron_plate' as ItemId, 30); k?.insert('copper_wire' as ItemId, 20);
    crates.push(b);
  }
  console.log(`AQ rogue scene: ${Object.entries(by).map(([k, v]) => `${k}:${v ? v.b.jobs[0] : 'x'}`).join(' ')} crates ${crates.length} machines ${lab ? R.rogue.machinesIn(lab).length : 0}`);
  const all = () => [...R.rt.values()].filter((q) => !q.b.dead && q.act !== 'gone');
  const calm = () => { for (const q of all()) { q.b.stress.v = 0; q.b.stress.phase = 'calm'; q.b.stress.alertAt = null; q.b.needs.food = q.b.needs.rest = q.b.needs.comfort = 100; } };
  g.speed = Number(new URLSearchParams(location.search).get('speed') ?? 3);
  /** wait (game time) until pred, or s game-seconds */
  const until = (pred: () => boolean, s: number) => new Promise<boolean>((res) => { const t0 = R.now; onFrame(() => { if (pred()) { res(true); return false; } if (R.now - t0 > s) { res(false); return false; } return true; }); });
  const results: Record<string, string> = {};
  const ends = new Map<number, { stress: number; immune: number; acts: Record<string, number>; t: number; kind: string }>();
  g.on('beast-rogue-end' as never, ((d: { id: number; stress: number; immune: number; acts: Record<string, number>; t: number; kind: string }) => ends.set(d.id, d)) as never);
  const starts = new Map<number, { kind: string; label: string; dur: number }>();
  g.on('beast-rogue' as never, ((d: { id: number; kind: string; label: string; dur: number }) => starts.set(d.id, d)) as never);
  const force = (rt: Rt) => {
    const b = rt.b, T = thresholds(body(b).temper);
    b.stress.immuneUntil = 0; b.stress.v = T.rogue; b.stress.phase = 'breaking'; b.stress.alertAt = R.now - 61;
    // a need in the red: the meter climbs (held at the top), so the model starts the episode. Rest, not food: the
    // ranch keeps food off the red for the first half hour (noStarve), and this scene is minutes old
    b.needs.rest = 5;
  };
  const focus = (rt: Rt) => { if (rt.c) look(rt.c.x, rt.c.z, 15, 205); };
  /** a beast that has strayed from the yard (chased off by an earlier episode's hunter) back to its home room first,
   *  so every episode starts where its targets are (the crates, the machines, the herd) */
  const stage = (rt: Rt) => {
    const c = rt.c; if (!c || Math.hypot(c.x - px, c.z - pz) < 18) return;
    const home = (rt.home !== null ? sys.set.byId(rt.home) : null) ?? pen; if (!home) return;
    const [x, z] = R.spotIn(home); c.x = x; c.z = z; c.path = null; c.mind = 'idle'; c.order = null;
  };
  /** start one archetype's episode through the model; resolves at its moment (the tally) or after s game-seconds */
  const episode = async (id: string, s = 60) => {
    const rt = by[id]; if (!rt?.c) return `${id}: no beast`;
    calm(); stage(rt); force(rt); focus(rt);
    starts.delete(rt.b.id); ends.delete(rt.b.id);
    const went = await until(() => starts.has(rt.b.id), 6);
    rt.b.needs.food = rt.b.needs.rest = 100;
    if (!went) return `${id}: no episode`;
    const run = R.rogue.runs.get(rt.b.id), want = SIGN[run?.kind ?? ''] ?? [];
    const hit = await until(() => { const r = R.rogue.runs.get(rt.b.id); if (rt.c) g.cam.lookAt(rt.c.x, rt.c.z); return !r || want.some((k) => (r.acts[k] ?? 0) > 0); }, s);
    return hit ? 'moment' : 'timeout';
  };
  /** end it through the model (its time up: rogueEnd, catharsis) and log it */
  const finish = async (id: string) => {
    const rt = by[id]; if (!rt) return `${id}: no beast`;
    const a = ARCHETYPE[id], st0 = starts.get(rt.b.id), run = R.rogue.runs.get(rt.b.id);
    const acts = run ? { ...run.acts } : {};
    if (rt.b.stress.phase === 'rogue') rt.b.stress.until = R.now;
    await until(() => ends.has(rt.b.id), 5);
    const e = ends.get(rt.b.id), kindWant = JOB[a.job].rogue.kind;
    const did = Object.entries(e?.acts ?? acts).map(([k, n]) => `${k} ${n}`).join(', ') || 'nothing';
    const ok = !!st0 && st0.kind === kindWant && (SIGN[kindWant] ?? []).some((k) => ((e?.acts ?? acts)[k] ?? 0) > 0) && !!e && Math.round(e.stress) === 30 && Math.abs(e.immune - 240) < 2;
    const line = `${ok ? 'OK  ' : 'FAIL'} ${a.name.toUpperCase()} (${rt.b.jobs[0] ?? 'no job'}) stress ${thresholds(body(rt.b).temper).rogue} -> ROGUE ${st0?.label ?? '-'} [${st0?.kind ?? '-'}] ${st0?.dur ?? 0}s; did: ${did}; ended at ${Math.round(e?.t ?? 0)}s -> stress ${Math.round(e?.stress ?? -1)}, immune ${Math.round(e?.immune ?? 0)} s`;
    results[id] = line;
    console.log('AQ ' + line);
    return line;
  };
  const rogue = async (id: string) => { const m = await episode(id); const l = await finish(id); return `${l} (${m})`; };
  /** the pre-alert: the meter climbing past 80 with a need in the red (the card goes amber) */
  const alert = async (id: string) => {
    const rt = by[id]; if (!rt?.c) return 'no beast';
    calm(); const T = thresholds(body(rt.b).temper);
    rt.b.stress.v = T.rogue - 3; rt.b.needs.rest = 5; rt.b.stress.immuneUntil = 0;   // the top a minute off at the climb (4/min a red need)
    focus(rt);
    const ok = await until(() => rt.b.stress.alertAt !== null, 8);
    return ok ? `alert ${rt.b.name}` : 'no alert';
  };
  const table = () => {
    const box = document.createElement('div'); box.className = 'k7-t16';
    Object.assign(box.style, { position: 'fixed', left: '16px', right: '16px', top: '16px', zIndex: '90', background: 'rgba(10,12,10,.93)', padding: '10px 14px', border: '2px solid #ffc560', whiteSpace: 'pre-wrap', lineHeight: '19px', fontSize: '16px' });
    box.textContent = `EVAL: STRESS FORCED TO THE TOP ON EACH ARCHETYPE: ITS EPISODE, THEN CATHARSIS\n\n${ORDER.map((id) => results[id] ?? `---- ${id}`).join('\n')}`;
    document.body.append(box);
    return true;
  };
  const rogueAll = async () => { for (const id of ORDER) await rogue(id); return table(); };
  look(S.mid[0], S.mid[1], 26);
  /** a low camera (the pitch eased down) on a point: a beast on its lead, the cage's door, the shearing */
  const cam = g.cam as unknown as { pitch: (d?: number) => number };
  const low = (on = true, p = 0.5) => { if (on) cam.pitch = () => p; else delete (cam as { pitch?: unknown }).pitch; return on; };
  /** the caught beast on the carrier's lead: the camera on the beast, the drone above it (phase, beast, drone) */
  const leadCam = (d = 7) => {
    const L = (g as unknown as { lead?: { tasks: { k: string; id: number; phase: string; drone: { x: number; z: number; name: string } | null }[] } }).lead;
    const t = L?.tasks.find((q) => q.k === 'lead'); if (!t) return 'no lead';
    const c = R.rtOf(t.id)?.c; if (!c) return 'no beast';
    look(c.x, c.z, d + c.size * 2.2, 200);
    return `${t.phase} ${R.rtOf(t.id)?.b.name} size ${c.size.toFixed(2)} drone ${t.drone ? Math.hypot(t.drone.x - c.x, t.drone.z - c.z).toFixed(1) + ' m' : 'none'}`;
  };
  return { S, by, crates, episode, finish, rogue, rogueAll, alert, table, results, calm, order: ORDER, low, leadCam };
}
