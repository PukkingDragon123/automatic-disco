// DECO system: one DecoLayer in the world scene (merged per 16 m chunk and size tier, LOD-culled by the camera), the
// rooms furnished by type as they close in (and again whenever what is in them changes), the fixed sites dressed when
// the colony is down, the machines' surroundings as they are built, and the claw's salvage of pickable pieces.
// ?test=deco&deco=0 turns it off (the QA "before").
import type { Game } from '../game/game';
import type { ExtClaw } from '../colony/salvage';
import { anyG } from '../research/util';
import { roomsOf } from '../rooms/system';
import { DecoLayer } from './layer';
import { furnishRoom, styleOf } from './furnish';
import { ctxOf, dressSites, machineSurrounds } from './sites';

export function install(g: Game) {
  if ((window as unknown as { __decoOff?: boolean }).__decoOff) return;
  const G = anyG(g), L = new DecoLayer(g.world.scene);
  const seed = ((G.opts?.seed ?? G.seed ?? 1) as number) | 0;
  const deco = { layer: L, trails: [] as [number, number][], sites: false };
  G.deco = deco;
  const ctx = ctxOf(g, L);

  // ---- rooms: furnish on a change of shape, type, contents or openings (polled: rooms installs after us)
  const sig = new Map<number, string>();
  let roomsRev = 0;
  const rooms = () => {
    const rs = roomsOf(g); if (!rs) return;
    const live = new Set<number>();
    for (const r of rs.set.list) {
      live.add(r.id);
      const s = r.enclosed ? `${r.rev}|${styleOf(r)}|${r.contents.length}|${r.openings.map((o) => o.kind + o.seg).join()}|${r.floor}|${r.y.toFixed(2)}` : '-';
      if (sig.get(r.id) === s) continue;
      sig.set(r.id, s); roomsRev++;
      L.removeTag('room:' + r.id);
      if (r.enclosed) try { furnishRoom(g, L, r, seed); } catch (e) { console.warn('deco room', e); }
    }
    for (const id of [...sig.keys()]) if (!live.has(id)) { sig.delete(id); L.removeTag('room:' + id); roomsRev++; }
  };
  // ---- machines outside rooms: oil cans, spare parts, toolboxes round them
  const mach = new Map<object, string>();
  let machRooms = -1;
  const machines = () => {
    const bs = g.factory?.buildings ?? [];
    const all = machRooms !== roomsRev; machRooms = roomsRev;
    const now = new Set<object>(bs);
    for (const [b, tag] of [...mach]) if (!now.has(b)) { L.removeTag(tag); mach.delete(b); }
    for (const b of bs) {
      if (!all && mach.has(b)) continue;
      mach.set(b, 'mach:' + b.cx + ',' + b.cz);
      try { machineSurrounds(ctx, b, seed); } catch (e) { console.warn('deco machine', e); }
    }
  };
  const sites = () => {
    if (deco.sites || !g.colony) return;
    deco.sites = true;
    const r = dressSites(g, L, seed);
    deco.trails = r.trails;
    // Teo's camp may come a moment after the colony: dress it then
    if (!r.camp) { let n = 0; const t = setInterval(() => { if (++n > 60 || anyG(g).guide?.camp) { clearInterval(t); L.removeTag('site:camp'); L.removeTag('site:trail'); const q = dressSites(g, L, seed); deco.trails = q.trails; } }, 1000); }
  };
  g.on('colony-ready', () => setTimeout(sites, 300));
  if (g.colony?.ready) setTimeout(sites, 300);

  // ---- salvage: the claw (or a drone) takes a pickable piece; the piece itself flies to the crate
  const hooked = new WeakSet<object>();
  const provider = (x: number, z: number): ExtClaw | null => {
    const near = L.near(x, z, 0.6, (p) => !!p.pick)[0]; if (!near) return null;
    const p = near.p, pk = p.pick!;
    return {
      name: pk.name, item: pk.item, stroke: 0.6,
      done: () => { if (!L.has(near.id)) return 0; const obj = L.lift(near.id); if (obj) g.world.scene.add(obj); return { n: pk.n, obj: obj ?? undefined }; },
    };
  };

  // the meadow lies flat under the outdoor pieces (debris, gear, crates), so they read from the colony camera; pressed
  // once, then again only where something has stirred it since (a few hundred cells, every 5 s)
  let pressT = 0;
  const press = () => {
    const F = anyG(g).world?.flora?.field as { press(x: number, z: number, r: number): void } | undefined; if (!F) return;
    L.each((p) => { if (p.tag && (p.tag.startsWith('site:') || p.tag.startsWith('mach:')) && p.y > -50) F.press(p.x, p.z, p.r + 0.2); });
  };
  let acc = 0.9;
  g.update$.push((dt: number) => {
    const s = g.colony?.salvage;
    if (s && !hooked.has(s)) { hooked.add(s); s.ext.push(provider); }
    acc += dt;
    if (acc >= 1) { acc = 0; try { rooms(); machines(); if (deco.sites && pressT++ % 5 === 0) press(); } catch (e) { console.warn('deco', e); } }
    try {
      L.flush();
      const c = g.cam;
      if (c) L.update(c.target, c.dist, c.cam.position);
    } catch (e) { console.warn('deco', e); }
  });
}
