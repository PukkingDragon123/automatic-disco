// THE PATH IN THE WORLD (V9 1): every table row and every Colony Index tier fires one VISIBLE world change. The PATH
// emits 'world-change' { id, row }; this file makes the ones that belong to the world itself (smoke, the weather
// mast, the survey beacon, the power poles ...); the story owns the storm, the grave and the sky clearing
// (story/teo.ts), the rooms and posters agents the memorial poster ('world-change' memorial-poster), the beasts agent
// the stiltwool herd and the predators on the ridge. A loaded run re-applies the rows it had reached.
//   bindWorld(game, path) -> { applied: Set<string> }
import type { Game } from '../game/game';
import { anyG } from './util';
import { ROWS, CI_WORLD, type Path } from './path';
import { roomsOf } from '../rooms/system';
import { boundsOf } from '../rooms/grid';

/** a colony lowpix model (Blender / lowpix pipeline) stood on the ground at a bearing and distance from the pod */
async function stand(g: Game, name: string, a: number, d: number, height: number, tag: string) {
  const G = anyG(g), P = G.colony?.pod; if (!P) return;
  const mm = await import('../colony/models');
  const m = await mm.lowpixModel?.(name, { height, origin: 'ground' }); if (!m) return;
  const x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
  const f = G.region?.freeNear?.(x, z, 3) as [number, number] | null | undefined;
  const px = f ? f[0] : x, pz = f ? f[1] : z;
  m.position.set(px, G.world.surfaceY(px, pz), pz); m.rotation.y = a + Math.PI; m.name = 'path:' + tag; m.userData.pathWorld = tag;
  G.world.scene.add(m);
}
/** smoke over the first finished room's roof, forever (the colony is lived in) */
function chimney(g: Game) {
  const G = anyG(g); let t = 0;
  G.update$?.push((dt: number) => {
    t += Math.max(0, dt); if (t < 0.45) return; t = 0;
    const R = roomsOf(g), r = R?.set.list.find((q) => q.enclosed); if (!r) return;
    const b = boundsOf(r.outline), y = G.world.surfaceY(b.cx, b.cz) + 3.2;
    G.fx?.burst?.(b.x1 - 0.8, y, b.z0 + 0.8, 1, 0x8a8478, { speed: 0.3, up: 1.4, size: 6, life: 3.2, grav: -0.25 });
  });
}

export function bindWorld(g: Game, path: Path) {
  const applied = new Set<string>();
  const apply = (id: string) => {
    if (!id || applied.has(id)) return; applied.add(id);
    const G = anyG(g);
    try {
      switch (id) {
        case 'chimney-smoke': chimney(g); break;
        case 'sky-clears': G.climate?.force?.(null, null); break;
        case 'power-poles': for (let k = 0; k < 3; k++) void stand(g, 'st_lamp', 1.9 + k * 0.35, 14 + k * 7, 3.2, id + k); break;
        case 'survey-beacon': void stand(g, 'st_sensor', -1.2, 22, 3.6, id); break;
        case 'weather-mast': void stand(g, 'st_relay', 2.6, 26, 7.5, id); break;
        default: break; // the story, rooms and beasts agents act on the rest (see the header)
      }
    } catch (e) { console.error('world change', id, e); }
  };
  g.on('world-change', (d: { id: string }) => apply(d?.id));
  g.on('ci-tier', (d: { tier: number }) => apply(CI_WORLD[d?.tier ?? 0]));
  // a loaded run: the rows it had reached already changed the world
  const replay = () => { for (const r of path.rows) for (const w of ROWS[r]?.world ?? []) if (w !== 'storm' && w !== 'teo-coughs') apply(w); };
  if (anyG(g).colony?.ready) queueMicrotask(replay); else g.on('colony-ready', () => replay());
  return { applied, apply };
}
