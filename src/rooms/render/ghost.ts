// THE ROOM GHOST (V9.md 4: "placement: a ghost preview"). What the ROOM tool shows in the world before anything is
// staked: the finished shell, built by the stage renderer from its real kit (footings, studs, boards, rafters, the door on
// the wall that faces the pod), drawn in the build mode's hologram on the outline being dragged and in the material the
// readout prices (hovering a material key turns the ghost to brick or iron); red where it cannot go. A door, window or
// wall port in hand shows only its own members on the wall metre it would take. The blueprint view prints the same
// meshes as its glowing ghost (userData.bpKind).
//   const G = new RoomGhost(parent, { ok: holoOk, bad: holoBad, bpOk: 3, bpBad: 4 })
//   G.shell(outline, mat, openings, y, ok)     a whole shell (rebuilt when one of them changes, at most every 80 ms)
//   G.opening(room, kind, segKey, ok)          one fitting on a room's wall
//   G.hide(); G.update(); G.dispose()
import * as THREE from 'three';
import { RoomSet, type Room } from '../rooms';
import { RoomsView } from './view';
import { cloneOutline, type Outline } from '../grid';
import type { Opening, OpeningKind } from '../shell';
import type { ShellMatId } from '../materials';

export interface GhostMats { ok: THREE.Material; bad: THREE.Material; bpOk: number; bpBad: number }
interface Want { key: string; build: () => { set: RoomSet; filter: ((r: Room, piece: number) => boolean) | null }; ok: boolean }
const REBUILD_MS = 80;

export class RoomGhost {
  readonly group = new THREE.Group();
  private key = '';
  private ok = true;
  private view: RoomsView | null = null;
  private want: Want | null = null;
  private lastBuild = 0;
  constructor(parent: THREE.Object3D, readonly mats: GhostMats) {
    this.group.name = 'room-ghost';
    this.group.visible = false;
    parent.add(this.group);
  }
  /** a whole shell on an outline */
  shell(o: Outline, mat: ShellMatId, openings: Opening[], y: number, ok: boolean) {
    const key = `S|${o.rects.map((r) => `${r.x},${r.z},${r.w},${r.d}`).join(';')}|${mat}|${openings.map((p) => p.kind + p.seg).join(',')}|${y.toFixed(2)}`;
    this.ask({ key, ok, build: () => {
      const set = new RoomSet(), r = set.add(cloneOutline(o), mat, { openings, y })!;
      full(r);
      return { set, filter: null };
    } });
  }
  /** a door, window or port on one wall metre of a room (only its members) */
  opening(room: Room, kind: OpeningKind, segKey: string, ok: boolean) {
    const key = `O|${room.id}|${room.rev}|${kind}|${segKey}|${room.y.toFixed(2)}`;
    this.ask({ key, ok, build: () => {
      const set = new RoomSet();
      const ops = room.openings.some((p) => p.seg === segKey) ? room.openings.map((p) => ({ ...p })) : [...room.openings.map((p) => ({ ...p })), { kind, seg: segKey }];
      const r = set.add(cloneOutline(room.outline), room.mat, { openings: ops, y: room.y })!;
      full(r);
      const plan = r.shell.plan, si = plan.segs.findIndex((s) => s.key === segKey);
      return { set, filter: (_r, piece) => piece >= 0 && plan.pieces[piece]?.kind === kind && plan.pieces[piece]?.seg === si };
    } });
  }
  hide() { this.want = null; this.group.visible = false; }
  private ask(w: Want) {
    this.want = w;
    if (w.key === this.key) { this.tint(w.ok); this.group.visible = true; return; }
    this.update();
  }
  /** per frame: catch up with a change the throttle held back */
  update() {
    const w = this.want;
    if (!w) return;
    if (w.key === this.key) return;
    const now = performance.now();
    if (now - this.lastBuild < REBUILD_MS && this.view) return;
    this.lastBuild = now;
    this.clear();
    try {
      const { set, filter } = w.build();
      const v = new RoomsView(this.group, set);
      v.filter = filter;
      v.update(0);
      this.view = v;
      this.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = false; m.receiveShadow = false; m.renderOrder = 5; m.frustumCulled = false;
      });
      this.key = w.key; this.ok = !w.ok;
      this.tint(w.ok);
      this.group.visible = true;
    } catch (e) { console.error('room ghost', e); this.key = w.key; }
  }
  /** the hologram: the build mode's good (blue) or bad (red) light over every member */
  private tint(ok: boolean) {
    if (ok === this.ok) return;
    this.ok = ok;
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.material = ok ? this.mats.ok : this.mats.bad;
      m.userData.bpKind = ok ? this.mats.bpOk : this.mats.bpBad;
    });
  }
  private clear() {
    if (!this.view) return;
    this.view.dispose();
    this.view = null; this.key = '';
  }
  dispose() { this.clear(); this.group.removeFromParent(); }
}

/** a shell with every unit delivered and laid */
function full(r: Room) {
  for (const [id, n] of Object.entries(r.shell.need)) r.shell.deliver(id, Math.ceil(n - 1e-6));
  r.shell.layAll();
}
