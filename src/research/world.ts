// THE PATH IN THE WORLD (V9 1): every table row and every Colony Index tier fires one VISIBLE world change. The PATH
// emits 'world-change' { id, row }; this file makes the ones that belong to the world itself (smoke, the memorial
// board by Teo's grave, the greener meadow, the power poles, the survey beacon, the weather mast); the story owns the
// storm, the grave and the sky clearing (story/teo.ts), the beasts agent the stiltwool and mossback herds ('stiltwool-herd', 'mossback-herd') and the
// predators on the ridge and the first wild raid ('predators-ridge', 'first-raid'). A loaded run re-applies the rows
// it had reached.
//   bindWorld(game, path) -> { applied: Set<string> }
import type { Game } from '../game/game';
import { anyG } from './util';
import { ROWS, CI_WORLD, type Path } from './path';
import { roomsOf } from '../rooms/system';
import { boundsOf } from '../rooms/grid';
import * as THREE from 'three';
import { placeGlb } from '../models/glb';
import { ensureGBuffer } from '../gfx/gbuf';
import { portrait } from '../social/portrait';
import { bitText, bitReady } from '../ui/kit/bitfont';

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
    t += Math.max(0, dt); if (t < 0.3) return; t = 0;
    const R = roomsOf(g), r = R?.set.list.find((q) => q.enclosed); if (!r) return;
    const b = boundsOf(r.outline), y = G.world.surfaceY(b.cx, b.cz) + 3.2;
    // a thin column of small grey puffs drifting up and off (not one big blob)
    G.fx?.burst?.(b.x1 - 0.8, y, b.z0 + 0.8, 2, 0x938c80, { speed: 0.16, up: 1.1, size: 3.2, life: 4, grav: -0.18, spread: 0.6 });
  });
}

/** CI 1: a memorial board beside Teo's grave: a hull panel off the wreck stood on a strut, his portrait (rendered from
 *  his own rig) and his name in the pixel font pinned to it. Before the storm there is no grave: it waits for one */
function memorialBoard(g: Game) {
  const G = anyG(g);
  const put = async () => {
    const gr = G.teo?.state?.grave as { x: number; z: number } | null | undefined;
    if (!gr) { setTimeout(put, 5000); return; }
    await bitReady().catch(() => undefined);
    const P = G.colony?.pod ?? { x: gr.x + 4, z: gr.z };
    const a = Math.atan2(P.x - gr.x, P.z - gr.z), x = gr.x + Math.sin(a + 1.3) * 1.6, z = gr.z + Math.cos(a + 1.3) * 1.6;
    const root = new THREE.Group(); root.name = 'path:memorial-poster'; root.userData.pathWorld = 'memorial-poster';
    root.position.set(x, G.world.surfaceY(x, z), z); root.rotation.y = a;
    placeGlb(root, 'wreck_strut', { x: 0, y: 0, z: -0.06, s: 0.34 });
    placeGlb(root, 'wreck_panel', { x: 0, y: 0.55, z: -0.04, rx: -Math.PI / 2 + 0.06, s: 0.3 });
    // the sheet: 48 x 64 art px, nearest-filtered (portrait, rule, name, years)
    const cv = document.createElement('canvas'); cv.width = 48; cv.height = 64;
    const c = cv.getContext('2d')!; c.imageSmoothingEnabled = false;
    c.fillStyle = '#e4d6b4'; c.fillRect(0, 0, 48, 64); c.fillStyle = '#b8a47c'; c.fillRect(0, 62, 48, 2); c.fillRect(46, 0, 2, 64);
    c.fillStyle = '#3a3024'; c.fillRect(5, 4, 38, 38);
    const pt = portrait('guide'); if (pt) c.drawImage(pt, 6, 5, 36, 36);
    c.fillStyle = '#8a4a2a'; c.fillRect(6, 45, 36, 1);
    try { bitText(c, 'TEO', 24, 46, { color: '#2a2118', outline: null, align: 'center' }); } catch { /* the font is not up */ }
    const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), new THREE.MeshLambertMaterial({ map: tex }));
    sheet.position.set(0, 0.86, 0.06); sheet.rotation.x = -0.06; sheet.castShadow = true;
    root.add(sheet);
    G.world.scene.add(root); ensureGBuffer(root);
    // the portrait may not be rendered on the first ask: paint it again once the renderer has it
    if (!pt) setTimeout(() => { const p2 = portrait('guide'); if (p2) { c.drawImage(p2, 6, 5, 36, 36); tex.needsUpdate = true; } }, 1500);
  };
  void put();
}
/** CI 2: the meadow round the colony greens (the composted ground takes): every plant within 45 m of the pod leans
 *  toward a lush green, strongest near the pens */
function fieldsGreen(g: Game) {
  const G = anyG(g), P = G.colony?.pod, F = G.world?.flora;
  if (!P || typeof F?.near !== 'function' || typeof F?.setTint !== 'function') return;
  const R = 45;
  F.near(P.x, P.z, R, (i: number, d2: number) => F.setTint(i, 0x4f9e2e, 0.18 + 0.4 * (1 - Math.sqrt(d2) / R)));
}

export function bindWorld(g: Game, path: Path) {
  const applied = new Set<string>();
  const apply = (id: string) => {
    if (!id || applied.has(id)) return; applied.add(id);
    const G = anyG(g);
    try {
      switch (id) {
        case 'chimney-smoke': chimney(g); break;
        case 'memorial-poster': memorialBoard(g); break;
        case 'fields-green': fieldsGreen(g); break;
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
