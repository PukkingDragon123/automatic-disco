// A finished room as a model on its own, for the build catalogue's cards, the hotbar and the data card
// (ui/build/vignette.ts liveModel): a 4 x 3 m plank shed built by the stage renderer itself, its door (and the
// tool's own opening) on the walls that face the catalogue's three-quarter camera.
//   roomModel('room' | 'door' | 'window' | 'port')   a THREE.Group, metres, standing on y = 0
import * as THREE from 'three';
import { RoomSet } from '../rooms';
import { RoomsView } from './view';
import { outline, segments } from '../grid';
import type { Opening } from '../shell';
import type { ShellMatId } from '../materials';

export function roomModel(tool: 'room' | 'door' | 'window' | 'port', mat: ShellMatId = 'plank'): THREE.Group {
  const set = new RoomSet(), o = outline({ x: 0, z: 0, w: 4, d: 3 });
  const segs = segments(o);
  // the south wall (+z) and the east wall (+x) face the card's camera
  const south = segs.filter((s) => s.nz > 0.5).sort((a, b) => Math.abs(a.mx - 2.5) - Math.abs(b.mx - 2.5));
  const east = segs.filter((s) => s.nx > 0.5).sort((a, b) => Math.abs(a.mz - 1.5) - Math.abs(b.mz - 1.5));
  const openings: Opening[] = [{ kind: 'door', seg: south[0].key }];
  if (tool === 'window' && east[0]) openings.push({ kind: 'window', seg: east[0].key });
  if (tool === 'port' && south[2]) openings.push({ kind: 'port', seg: south[2].key });
  const r = set.add(o, mat, { openings })!;
  for (const [id, n] of Object.entries(r.shell.need)) r.shell.deliver(id, Math.ceil(n - 1e-6));
  r.shell.layAll();
  const g = new THREE.Group();
  const view = new RoomsView(g, set);
  view.update(0);
  g.name = 'room-preview';
  return g;
}
