// ?test=deco: the colony dressed by the deco system (src/deco) in the real game (story off): seven finished rooms
// beside the pod, one of each furnished type (Workshop, Gene Lab, Mess Hall, Bunkhouse, Storeroom, Clinic, Breeding
// Pen), each with its machines; Teo's camp, the wreck along the skid, the trails between them. &deco=0 runs the same
// colony with the deco system off (the "before" shots and the FPS baseline).
// window.__dq drives the shots from {eval} steps:
//   __dq.go('workshop' | 'lab' | 'mess' | 'bunk' | 'store' | 'clinic' | 'pen' | 'pod' | 'camp' | 'wreck' | 'trail' | 'overview')
//   __dq.fps(seconds) -> frames per second over that time      __dq.stats() -> deco pieces, chunks, draw calls
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import { roomsOf } from '../rooms/system';
import { outline, segments, boundsOf } from '../rooms/grid';
import type { Room } from '../rooms/rooms';
import { wreckIn } from '../models/debris';
import { anyG } from '../research/util';

type View = 'workshop' | 'lab' | 'mess' | 'bunk' | 'store' | 'clinic' | 'pen' | 'pod' | 'camp' | 'wreck' | 'trail' | 'overview';

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 11);
  if (P.get('deco') === '0') (window as unknown as { __decoOff?: boolean }).__decoOff = true;
  const { Game } = await import('../game/game');
  try { localStorage.removeItem(`oddworld.colony.${seed}`); } catch { /* storage off */ }
  const g = new Game(engine, input, { seed, biome: 'meadow', story: false });
  engine.setScreen(g);
  g.cam.edgePan = false;
  const G = anyG(g);
  const pod = g.colony!.pod;
  const rooms: Partial<Record<View, Room | null>> = {};
  const f = g.factory, sys = roomsOf(g)!;
  const put = (kind: string, x: number, z: number, r = 0) => { const b = f.place(kind as never, Math.round(x), Math.round(z), r, true); if (!b) console.warn('DQ place refused', kind, x, z, f.why(kind as never, Math.round(x), Math.round(z), r, true)); else (b as unknown as { built?: number; progress?: number }).progress = 1; return b; };
  const clear = (x0: number, z0: number, x1: number, z1: number) => { const F = g.world.flora, cut: number[] = []; F.near((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1, (i) => { if (F.x[i] >= x0 && F.x[i] <= x1 && F.z[i] >= z0 && F.z[i] <= z1) cut.push(i); }); for (const i of cut) F.remove(i); };
  const siteFor = (w: number, d: number, fx: number, fz: number): [number, number] | null => {
    for (let r = 0; r < 60; r += 1) for (let k = 0, n = Math.max(1, Math.round(r * 3)); k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = Math.round(fx + Math.cos(a) * r), z = Math.round(fz + Math.sin(a) * r);
      if (!sys.siteReasons(outline({ x, z, w, d })).filter((q) => !/tree|plant/i.test(q)).length) return [x, z];
    }
    return null;
  };
  const room = (w: number, d: number, fx: number, fz: number, floor: string | null = null): Room | null => {
    const at = siteFor(w, d, fx, fz); if (!at) { console.warn('DQ no site', w, d); return null; }
    clear(at[0] - 1, at[1] - 1, at[0] + w + 1, at[1] + d + 1);
    const o = outline({ x: at[0], z: at[1], w, d }), seg = segments(o).find((q) => q.nz === 1 && !q.corner0 && !q.corner1) ?? segments(o)[0];
    const win = segments(o).find((q) => q.nz === -1 && !q.corner0 && !q.corner1 && q.along === 2);
    const r = sys.place(o, 'plank', { floor: floor as never, openings: [{ kind: 'door', seg: seg.key }, ...(win ? [{ kind: 'window', seg: win.key }] : [])] as never });
    if (!r) return null;
    for (const [id, n] of Object.entries(r.shell.need)) r.shell.deliver(id, Math.ceil(n));
    r.shell.laid = r.shell.plan.work;
    return r;
  };
  const at = (r: Room | null, dx: number, dz: number): [number, number] => { const b = r ? boundsOf(r.outline) : { x0: pod.x, z0: pod.z }; return [b.x0 + dx, b.z0 + dz]; };
  // a ring of rooms round the pod, 14-20 m out
  const ox = pod.x, oz = pod.z;
  rooms.workshop = room(7, 5, ox + 12, oz - 4, 'plank');
  if (rooms.workshop) { put('constructor', ...at(rooms.workshop, 1, 1)); put('field_bench', ...at(rooms.workshop, 4, 1)); }
  rooms.lab = room(8, 6, ox + 12, oz + 8, 'concrete');
  if (rooms.lab) { put('sequencer', ...at(rooms.lab, 1, 1)); put('splice_rig', ...at(rooms.lab, 5, 1)); put('research_desk', ...at(rooms.lab, 5, 3)); }
  rooms.mess = room(6, 5, ox - 14, oz + 6, 'plank');
  if (rooms.mess) { put('trough', ...at(rooms.mess, 1, 1)); put('trough', ...at(rooms.mess, 3, 1)); put('crate', ...at(rooms.mess, 5, 1)); }
  rooms.bunk = room(8, 5, ox - 14, oz - 6, 'plank');
  if (rooms.bunk) { put('straw_bed', ...at(rooms.bunk, 1, 1)); put('straw_bed', ...at(rooms.bunk, 3, 1)); put('straw_bed', ...at(rooms.bunk, 5, 1)); put('lamp', ...at(rooms.bunk, 7, 1)); }
  rooms.store = room(5, 4, ox - 2, oz - 16, 'plank');
  if (rooms.store) { put('crate', ...at(rooms.store, 1, 1)); put('shelf', ...at(rooms.store, 3, 1)); }
  rooms.clinic = room(6, 5, ox + 2, oz + 18, 'concrete');
  if (rooms.clinic) { put('implant_table', ...at(rooms.clinic, 1, 1)); put('lamp', ...at(rooms.clinic, 5, 1)); }
  rooms.pen = room(8, 6, ox - 4, oz + 20, null);
  if (rooms.pen) { put('nest', ...at(rooms.pen, 1, 1)); put('trough', ...at(rooms.pen, 4, 1)); put('straw_bed', ...at(rooms.pen, 1, 3)); put('straw_bed', ...at(rooms.pen, 5, 2)); }
  sys.set.tick();
  for (const r of Object.values(rooms)) if (r) sys.cutaway(r.id, true);
  console.log('DQ rooms', Object.entries(rooms).map(([k, r]) => `${k}:${r ? r.type ?? r.classify().best : 'none'}`).join(' '));

  const look = (x: number, z: number, d: number, yaw = 200) => { g.cam.lookAt(x, z, true); g.cam.dist = g.cam.distGoal = d; g.cam.yaw = g.cam.yawGoal = (yaw * Math.PI) / 180; };
  const centre = (r: Room | null | undefined): [number, number] => { if (!r) return [ox, oz]; const b = boundsOf(r.outline); return [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]; };
  const dq = {
    g, rooms,
    async go(v: View) {
      if (v === 'pod') { const u = G.unlocks as { has(f: string): boolean } | undefined; if (u) { const h = u.has.bind(u); u.has = (f: string) => f === 'pod:interior' || h(f); } const { enterPod } = await import('../pod/interior/index'); await enterPod(g); return 'pod'; }
      if (v === 'overview') { look(ox, oz + 2, 92, 205); return v; }
      if (v === 'camp') { const c = G.guide?.camp?.root as THREE.Object3D | undefined; if (c) look(c.position.x, c.position.z, 13, 215); return !!c; }
      if (v === 'wreck') { const w = wreckIn(g.world.scene) as unknown as { pieces?: { x: number; z: number }[] } | null; const p = w?.pieces ?? []; if (p.length) { const x = p.reduce((s, q) => s + q.x, 0) / p.length, z = p.reduce((s, q) => s + q.z, 0) / p.length; look(x, z, 18, 200); } return p.length; }
      if (v === 'trail') { const d = G.deco as { trails?: [number, number][] } | undefined; const t = d?.trails?.[Math.floor(d.trails.length / 2)]; look(t ? t[0] : ox + 20, t ? t[1] : oz, 16, 210); return !!t; }
      const [x, z] = centre(rooms[v]); look(x, z, 15, 205); return !!rooms[v];
    },
    fps(s = 6): Promise<number> {
      return new Promise((res) => { let n = 0; const t0 = performance.now(); const tick = () => { n++; if (performance.now() - t0 < s * 1000) requestAnimationFrame(tick); else res(+(n / ((performance.now() - t0) / 1000)).toFixed(2)); }; requestAnimationFrame(tick); });
    },
    stats() { const d = G.deco as { layer?: { count: number; root: THREE.Object3D } } | undefined; let draws = 0; d?.layer?.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible) draws++; }); const tags: Record<string, number> = {}; for (const p of (d?.layer as unknown as { pieces?: Map<number, { tag?: string }> })?.pieces?.values() ?? []) { const t = (p.tag ?? '-').split(':')[0] + ':' + ((p.tag ?? '').startsWith('site') ? p.tag!.split(':')[1] : ''); tags[t] = (tags[t] ?? 0) + 1; } return { tags, pieces: d?.layer?.count ?? 0, draws, calls: (engine as unknown as { renderer?: THREE.WebGLRenderer }).renderer?.info.render.calls }; },
  };
  look(ox, oz, 60, 205);
  (window as unknown as { __dq: typeof dq }).__dq = dq;
}
