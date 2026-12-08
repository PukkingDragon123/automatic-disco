// DECO · the crash pod's cabin: six years of one man's things in an octagon 4.6 m across. Photos and prints on the
// standing walls (each checked flat against the quilting by rays: nothing mounted there, nothing clips), and small
// things at the foot of the walls: a med kit, tins, a torch, books, tools, tape, a thermos. Each foot piece joins the
// cabin's `blocked` list, so the player's own decor never lands on it.
// Call right after buildRoom(), while the room's root is still at the origin (its frame is the cabin's).
import * as THREE from 'three';
import { DecoLayer, kindBox } from './layer';
import { lpKinds, ph, pics, Rng } from './dress';
import { picSize } from './ph';
import { R, wallHeight, type Room as Cabin } from '../pod/interior/room';

const FOOT = [...lpKinds('personal', 'med', 'paper', 'food', 'light', 'tool', 'elec'), ...ph('lab_toolbox', 'modified_thermos', 'small_plastic_torch', 'can_rusted', 'lab_clipboard', 'binoculars', 'old_gas_mask', 'lab_radio', 'cassette_player', 'lubricant_spray')];
const WALL_PICS = [...pics('ph_crew', 'ph_crew2', 'ph_earth', 'ph_ship', 'ph_aurora', 'ph_himal', 'ph_mars', 'ph_wave', 'kid', 'calendar', 'chart', 'firstaid', 'unaa', 'earth', 'nebula', 'mars', 'safety')];

export function dressPod(room: Cabin, seg = 8): DecoLayer | null {
  if ((window as unknown as { __decoOff?: boolean }).__decoOff) return null;
  const root = room.root;
  root.updateMatrixWorld(true);
  const solids = root.children.slice();
  const L = new DecoLayer(root), rng = new Rng(0x90d), r = (a: number, b: number) => a + (b - a) * rng.next();
  const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3();
  const cast = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far = 4) => { ray.set(o.set(ox, oy, oz), d.set(dx, dy, dz).normalize()); ray.far = far; const h = ray.intersectObjects(solids, true); return h.length ? h[0] : null; };
  ray.set(o.set(0.3, 1.2, 0.2), d.set(0, -1, 0)); ray.far = 3;
  const fy = ray.intersectObject(room.floor, true)[0]?.point.y ?? 0;
  const onFloor = (x: number, z: number, top: number) => { const h = cast(x, top + 0.5, z, 0, -1, 0, top + 1); return !!h && Math.abs(h.point.y - fy) < 0.015; };
  const wallW = 2 * R * Math.tan(Math.PI / seg);
  const placed: { x: number; z: number; r: number }[] = [];

  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a);
    // a point in wall i's frame (t along the wall, dist in from it) in the cabin frame
    const W = (t: number, dist: number): [number, number] => [sx * (R - dist) - cz * t, cz * (R - dist) + sx * t];
    const h = wallHeight(i);
    // ---- pictures on the standing walls
    if (h > 1 && i !== 5) {
      const rects: [number, number, number, number][] = [];
      for (let k = 0, n = h > 2 ? 4 : 2; k < n * 6 && rects.length < n; k++) {
        const kind = WALL_PICS[Math.floor(rng.next() * WALL_PICS.length)], name = kind.slice(4);
        const s = name.startsWith('ph_') ? 1 : 0.5, [pw, ph_] = picSize(name).map((v) => v * s);
        const t = r(-wallW / 2 + 0.25 + pw / 2, wallW / 2 - 0.25 - pw / 2), y0 = h > 2 ? r(0.95, 1.75 - ph_) : r(0.55, h - 0.12 - ph_);
        if (rects.some((q) => t - pw / 2 < q[1] + 0.06 && t + pw / 2 > q[0] - 0.06 && y0 < q[3] + 0.06 && y0 + ph_ > q[2] - 0.06)) continue;
        // the wall must be clear and near-flat over the whole picture
        let lo = 9, hi = 0;
        for (const u of [-0.5, 0, 0.5]) for (const v of [0.05, 0.5, 0.95]) {
          const [px, pz] = W(t + u * pw, 1.5), hit = cast(px, y0 + v * ph_, pz, sx, 0, cz, 2);
          const dd = hit ? hit.distance : 9; lo = Math.min(lo, dd); hi = Math.max(hi, dd);
        }
        if (hi > 2 || hi - lo > 0.05 || lo < 1.5 - 0.22) continue;
        rects.push([t - pw / 2, t + pw / 2, y0, y0 + ph_]);
        const [px, pz] = W(t, 1.5 - lo + 0.006);
        L.add({ kind, x: px, y: y0, z: pz, ry: a + Math.PI, rz: r(-0.04, 0.04), s, tag: 'pod' });
      }
    }
    // ---- small things at the foot of the wall
    for (let k = 0, m = 0; k < 10 && m < 3; k++) {
      const kind = FOOT[Math.floor(rng.next() * FOOT.length)], b = kindBox(kind); if (!b || Math.max(b[0], b[2]) > 0.5 || b[1] > 0.5) continue;
      const t = r(-wallW / 2 + 0.3, wallW / 2 - 0.3);
      const [qx, qz] = W(t, 0.6), back = cast(qx, 0.12, qz, sx, 0, cz, 1);
      if (!back) continue;
      const half = Math.max(b[0], b[2]) / 2, dist = 0.6 - back.distance + half + 0.03;
      if (dist > 0.5) continue;
      const [x, z] = W(t, dist), rr = half + 0.04;
      if (room.blocked.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + rr) || placed.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + rr)) continue;
      if (![[0, 0], [-half, -half], [half, -half], [-half, half], [half, half]].every(([u, v]) => onFloor(x + u, z + v, b[1]))) continue;
      const ry = a + Math.PI + r(-0.5, 0.5), c = Math.cos(ry), s = Math.sin(ry);
      L.add({ kind, x: x - (b[3] * c + b[4] * s), y: fy, z: z - (-b[3] * s + b[4] * c), ry, tag: 'pod' });
      placed.push({ x, z, r: rr }); m++;
    }
  }
  for (const q of placed) room.blocked.push(q);
  L.flush();
  return L;
}
