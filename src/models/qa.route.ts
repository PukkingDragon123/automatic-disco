// ?test=models: the art-bio models (src/models/props9.ts, tools/blender/models/{bio_,pen_,prop_}*.py) furnishing
// real rooms in the game (story off), each room finished on the spot and its cutaway pinned open.
//   &scene=lab     (default) a Gene Lab: concrete floor, Sequencer, Splice Rig, Sampler, a shelf, a lamp, a planter box
//                  and a plant pot (local species), a vial crate and fodder sacks; all of it forced to work (the carousel turns, the carriage travels)
//   &scene=barn    a Barn: a plank room with a window, a trough, two straw-bed stalls, a lamp, a shelf, a Shearing Post,
//                  fodder sacks and the lead pole; a Dungbull and a Longstride live in it (the ranch's own beasts)
//   &scene=clinic  a Clinic mid-install: the Implant Table, a lamp, a shelf, a sampler; a Fourhand booked for a neural
//                  tab is walked onto the table and held there under the hoops
//                  (held at 40% for the screenshots; &finish lets it run out)
//   &all           the gallery: every PROPS9 model near the core (buildings placed, loose props set down), working
//   &dist, &yaw (degrees), &pitch frame the camera; &t sim seconds before the first frame (default 4)
// Logs "MODELS <scene>: <n>/<m> drawn from .glb ... room <type>" once every building is drawn from its .glb (or after
// 3 minutes); window.__models.status() gives the same, .look(kind, dist, yaw) frames one piece.
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { BiomeKey } from '../world/region';
import type { Game } from '../game/game';
import type { FBuilding } from '../factory/factory';
import type { FKind } from '../factory/defs';
import { FDEFS } from '../factory/defs';
import type { Room } from '../rooms/rooms';
import type { GlbMachineBatch } from '../factory/glbMachines';
import { GLB_MACHINES } from '../factory/glbMachines';
import { outline, segments, boundsOf } from '../rooms/grid';
import { PROPS9, placeProp, preloadProps } from './props9';
import * as THREE from 'three';

type FX = { step(dt: number): void; render: { glb: Map<string, GlbMachineBatch>; group: THREE.Object3D } };
type Piece = { k: string; x: number; z: number; r?: number };
type Loose = { k: string; x: number; z: number; y?: number; ry?: number; rx?: number; rz?: number };
/** the rooms in cells: pieces at their footprint's corner cell (the factory's placement), loose props at metres */
const SCENES: Record<string, { w: number; d: number; mat: 'plank' | 'brick'; floor: string | null; pieces: Piece[]; loose: Loose[] }> = {
  lab: {
    w: 9, d: 7, mat: 'brick', floor: 'concrete',
    pieces: [{ k: 'sequencer', x: 1, z: 1 }, { k: 'splice_rig', x: 4, z: 1 }, { k: 'sampler', x: 7, z: 1 }, { k: 'shelf', x: 1, z: 4, r: 0 },
      { k: 'lamp', x: 7, z: 4 }, { k: 'planterbox', x: 7, z: 5 }, { k: 'plant_pot', x: 8, z: 5 }],
    loose: [{ k: 'vial_crate', x: 4.0, z: 4.7, ry: 0.3 }, { k: 'fodder_sack', x: 5.2, z: 5.3, ry: -0.6 }, { k: 'crate', x: 3.6, z: 5.9, ry: 0.1 }],
  },
  barn: {
    w: 10, d: 8, mat: 'plank', floor: null,
    pieces: [{ k: 'straw_bed', x: 1, z: 1 }, { k: 'straw_bed', x: 3, z: 1 }, { k: 'trough', x: 6, z: 1 }, { k: 'lamp', x: 5, z: 1 },
      { k: 'shelf', x: 8, z: 4 }, { k: 'shearing_post', x: 6, z: 6 }],
    loose: [{ k: 'fodder_sack', x: 8.4, z: 1.6, ry: 0.5 }, { k: 'fodder_sack', x: 9.0, z: 2.2, ry: -0.3 }, { k: 'lead_pole', x: 5.6, z: 4.6, y: 0.03, ry: 1.2 },
      { k: 'crate', x: 9.2, z: 6.6, ry: -0.2 }],
  },
  clinic: {
    w: 8, d: 7, mat: 'plank', floor: 'concrete',
    pieces: [{ k: 'implant_table', x: 2, z: 2 }, { k: 'lamp', x: 6, z: 1 }, { k: 'plant_pot', x: 7, z: 1 }, { k: 'shelf', x: 1, z: 5 }, { k: 'sampler', x: 6, z: 5 }],
    loose: [{ k: 'vial_crate', x: 4.6, z: 5.6, ry: -0.4 }],
  },
};
/** the loose props (no building def): placed as models; a building kind without a def (shearing_post) likewise */
const isBuilding = (k: string) => !!FDEFS[k as FKind];

function fell(g: Game, x: number, z: number, w: number, d: number, pad: number) {
  const F = g.world.flora, cut: number[] = [];
  F.near(x + w / 2, z + d / 2, Math.hypot(w, d) / 2 + pad, (i) => { if (F.x[i] > x - pad && F.x[i] < x + w + pad && F.z[i] > z - pad && F.z[i] < z + d + pad) cut.push(i); });
  for (const i of cut) F.remove(i);
}
function finish(r: Room) {
  for (const [id, n] of Object.entries(r.shell.need)) { const k = Math.ceil(n - 1e-6) - (r.shell.got[id] ?? 0); if (k > 0) r.shell.deliver(id, k); }
  r.shell.laid = r.shell.cap();
}

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 5), biome = (P.get('biome') ?? 'meadow') as BiomeKey;
  try { localStorage.removeItem(`oddworld.colony.${seed}`); } catch { /* storage off */ }
  const { Game } = await import('../game/game');
  const { roomsOf } = await import('../rooms/system');
  const g: Game = new Game(engine, input, { seed, biome, story: false });
  const f = g.factory, core = f.hive.core!, sys = roomsOf(g)!, fx = f as unknown as FX;
  void preloadProps();
  const list: FBuilding[] = [], props: THREE.Object3D[] = [];
  const scene = P.has('all') ? 'all' : (P.get('scene') ?? 'lab');
  let mid = { x: core.x, z: core.z }, room: Room | null = null;
  const extra: Record<string, unknown> = {};
  const groundY = (x: number, z: number) => g.region.heightAt(x, z);
  const loose = (k: string, x: number, z: number, y: number, o: Partial<Loose> = {}) => {
    const h = placeProp(fx.render.group, k, { x, y, z, ry: o.ry ?? 0, rx: o.rx ?? 0, rz: o.rz ?? 0 });
    if (h) props.push(h);
    return h;
  };

  if (scene === 'all') {
    const kinds = Object.keys(PROPS9), S = 5, cols = 5, rows = Math.ceil(kinds.length / cols);
    let at: [number, number] | null = null;
    for (let rad = 10; rad <= 70 && !at; rad += 2) for (let a = 0; a < 24 && !at; a++) {
      const ox = Math.round(core.x + Math.cos((a / 24) * Math.PI * 2) * rad - (cols * S) / 2), oz = Math.round(core.z + Math.sin((a / 24) * Math.PI * 2) * rad - (rows * S) / 2);
      fell(g, ox - 1, oz - 1, cols * S + 2, rows * S + 2, 1);
      if (kinds.every((k, i) => !isBuilding(k) || !f.why(k as FKind, ox + (i % cols) * S, oz + Math.floor(i / cols) * S, 0, true))) at = [ox, oz];
    }
    if (!at) { console.error('MODELS gallery FAIL: no ground'); return; }
    kinds.forEach((k, i) => {
      const x = at![0] + (i % cols) * S, z = at![1] + Math.floor(i / cols) * S;
      if (isBuilding(k)) { const b = f.place(k as FKind, x, z, 0, true); if (b) { b.rise = 1; list.push(b); } else console.warn('MODELS gallery: refused', k, f.why(k as FKind, x, z, 0, true)); }
      else loose(k, x + 0.5, z + 0.5, groundY(x + 0.5, z + 0.5) + (k === 'lead_pole' ? 0.03 : 0));
    });
    mid = { x: at[0] + (cols * S) / 2 - 1, z: at[1] + (rows * S) / 2 - 1 };
  } else {
    const S0 = SCENES[scene] ?? SCENES.lab;
    // a site near the core the rooms system takes (its step rule), plants felled
    let site: [number, number] | null = null;
    // keep clear of the landed pod and its draped chute (the cloth's box, padded), so the shots show only the room
    const cm = g.world.scene.getObjectByName('pod-chute'), cb = cm ? new THREE.Box3().setFromObject(cm).expandByScalar(1.5) : null;
    const clear = (x: number, z: number) => Math.hypot(x + S0.w / 2 - core.x, z + S0.d / 2 - core.z) > 12
      && (!cb || x + S0.w < cb.min.x || x > cb.max.x || z + S0.d < cb.min.z || z > cb.max.z);
    for (let r = 12; r < 70 && !site; r += 1) for (let k = 0, n = Math.max(1, Math.round(r * 3)); k < n && !site; k++) {
      const a = (k / n) * Math.PI * 2, x = Math.round(core.x + Math.cos(a) * r), z = Math.round(core.z + Math.sin(a) * r);
      if (!clear(x, z)) continue;
      const why = sys.siteReasons(outline({ x, z, w: S0.w, d: S0.d })).filter((q) => !/tree|plant/i.test(q));
      if (!why.length) site = [x, z];
    }
    if (!site) { console.error(`MODELS ${scene} FAIL: no site for the room`); return; }
    const [ox, oz] = site;
    fell(g, ox, oz, S0.w, S0.d, 1.5);
    const o = outline({ x: ox, z: oz, w: S0.w, d: S0.d });
    room = sys.place(o, S0.mat, { floor: S0.floor as never });
    if (!room) { console.error(`MODELS ${scene} FAIL: the room would not go down: ${sys.siteWhy(o)}`); return; }
    const dw = room.addOpening('door', ox + Math.floor(S0.w / 2) + 0.5, oz + S0.d);
    if (dw) console.warn(`MODELS ${scene}: door refused: ${dw}`);
    for (const sg of segments(room.outline)) if (sg.nx !== 0 && !sg.corner0 && !sg.corner1 && Math.abs(sg.mz - (oz + S0.d / 2)) < 1.5) room.addOpeningOn('window', sg.key);
    finish(room);
    let fy = groundY(ox + S0.w / 2, oz + S0.d / 2);
    for (const p of S0.pieces) {
      if (!isBuilding(p.k)) continue;
      const b = f.place(p.k as FKind, ox + p.x, oz + p.z, p.r ?? 0, true);
      if (!b) { console.error(`MODELS ${scene}: could not place ${p.k}: ${f.why(p.k as FKind, ox + p.x, oz + p.z, p.r ?? 0, true)}`); continue; }
      b.rise = 1; list.push(b); fy = b.y;
    }
    for (const p of S0.pieces) if (!isBuilding(p.k)) loose(p.k, ox + p.x, oz + p.z, fy, { ry: 0 });
    for (const p of S0.loose) loose(p.k, ox + p.x, oz + p.z, fy + (p.y ?? 0), p);
    sys.set.tick();
    sys.cutaway(room.id, true);
    mid = { x: ox + S0.w / 2, z: oz + S0.d / 2 };
    // the beasts (the ranch's own): the Barn's Dungbull and Longstride, the Clinic's Fourhand on the table
    const { ranchOf } = await import('../beasts/ranch');
    const { ARCHETYPE, archetypeGenome } = await import('../beasts/archetypes');
    const R = ranchOf(g);
    if (R && scene === 'barn') {
      const trough = list.find((b) => b.kind === 'trough');
      const { FODDER } = await import('../beasts/furniture');
      trough?.inBuf.set(FODDER() as never, 24);
      const add = (id: string) => { const a = ARCHETYPE[id]; const [x, z] = R.spotIn(room!); return R.addBeast(archetypeGenome(a, 3 + id.length), x, z, { home: room!.id, implants: a.implants }); };
      extra.beasts = { dung: add('dungbull'), stride: add('longstride') };
    }
    if (R && scene === 'clinic') {
      const table = list.find((b) => b.kind === 'implant_table')!;
      const a = ARCHETYPE.fourhand, rt = R.addBeast(archetypeGenome(a, 11), table.x + 1.5, table.z + 2.5, { home: room.id, implants: a.implants });
      f.put('neural_tab' as never, 2);
      const why = rt ? R.operate(rt.b.id, 'neural_tab', 'install') : 'no beast';
      if (rt?.c) { rt.c.x = table.x + 0.2; rt.c.z = table.z + 0.2; }
      extra.patient = rt; extra.booked = why ?? 'booked';
    }
  }
  // everything works (its status forced after each sim step): the parts move, the lamps glow
  const step0 = fx.step.bind(f);
  const patient = extra.patient as { op?: { phase: string; t: number; dur: number } | null } | undefined;
  fx.step = (dt) => {
    step0(dt); for (const b of list) { b.status = 'working'; b.running = true; }
    // the Clinic is shown mid-install: the operation is held at 40% once the patient is on the table
    if (patient?.op?.phase === 'table' && !P.has('finish')) patient.op.t = Math.min(patient.op.t, patient.op.dur * 0.4);
  };
  const t = Number(P.get('t') ?? 4);
  for (let i = 0, n = Math.round(t * 20); i < n; i++) fx.step(1 / 20);
  engine.setScreen(g);
  g.cam.edgePan = false;
  const frame = () => {
    g.cam.followFn(null);
    g.cam.lookAt(mid.x, mid.z, true);
    g.cam.distGoal = g.cam.dist = Number(P.get('dist') ?? (scene === 'all' ? 30 : 15));
    g.cam.yaw = g.cam.yawGoal = (Number(P.get('yaw') ?? 20) * Math.PI) / 180;
    if (P.has('pitch')) { const c = g.cam as unknown as { pitch: number; pitchGoal?: number }; c.pitch = Number(P.get('pitch')); if ('pitchGoal' in c) c.pitchGoal = c.pitch; }
  };
  if (!document.getElementById('models-qa-css')) { const st = document.createElement('style'); st.id = 'models-qa-css'; st.textContent = '.sub7{display:none!important}'; document.head.append(st); }
  frame(); setTimeout(frame, 300); setTimeout(frame, 1500);
  const status = () => {
    const drawn = new Set<FBuilding>();
    for (const gb of fx.render.glb.values()) for (const b of gb.list) drawn.add(b);
    const mapped = list.filter((b) => GLB_MACHINES[b.kind]);
    const loaded = props.filter((h) => h.children.length > 0).length;
    return {
      glb: mapped.filter((b) => drawn.has(b)).length, of: mapped.length, procedural: mapped.filter((b) => !drawn.has(b)).map((b) => b.kind),
      props: `${loaded}/${props.length}`, room: room ? (room.type ?? room.label()) : null, check: room ? room.classify().text : null,
      status: Object.fromEntries(list.map((b) => [b.kind, b.status])), ...(extra.booked ? { booked: extra.booked } : {}),
    };
  };
  const t0 = performance.now();
  const report = () => {
    const s = status();
    if ((s.glb < s.of || props.some((h) => !h.children.length)) && performance.now() - t0 < 180000) { setTimeout(report, 500); return; }
    console.log(`MODELS ${scene}: ${s.glb}/${s.of} drawn from .glb, props ${s.props} after ${((performance.now() - t0) / 1000).toFixed(1)} s${s.procedural.length ? ' (procedural: ' + s.procedural.join(', ') + ')' : ''} room ${s.room} [${s.check}] status ${JSON.stringify(s.status)}${s.booked ? ' booked ' + s.booked : ''}`);
  };
  report();
  const look = (kind: string, d = 8, yaw = 20) => {
    const b = list.find((q) => q.kind === kind);
    if (b) mid = { x: b.x, z: b.z }; else return false;
    frame(); g.cam.distGoal = g.cam.dist = d; g.cam.yaw = g.cam.yawGoal = (yaw * Math.PI) / 180; return true;
  };
  (window as unknown as { __models: unknown }).__models = { g, f, room, list, props, status, look, extra, bounds: room ? boundsOf(room.outline) : null };
}
