// The stage renderer: every room as a few merged meshes (one per material slot) holding all of its members, each
// member shown only once the builders have laid its share of the delivered units. A member that appears slides up
// into place (0.25 s, ease-out-back) after a 0-40 ms stagger, so a wall metre goes up board by board. Hidden members
// are collapsed to a point (no draw, no shadow). The site stockpile (delivered, not yet laid) sits beside the room.
//
//   const view = new RoomsView(scene, rooms)      one per game (rooms/system.ts) or test scene
//   view.update()                                 every frame: new / removed / replanned rooms, member reveals
//   view.roomGroup(id)                            a room's THREE.Group (cutaways, selection flags)
//   view.onPiece = (room, piece, sub) => ...      a member appeared (the juice hook: a tok per delivered unit)
//   view.cutaway(id, on)                          the cutaway (pod/interior/cutaway.ts): roof to 15%, near walls to 1 m
//   view.settle(id)                               the finished roof dips 5 cm and springs back (the completion juice);
//                                                 a cutaway waits 1.6 s so the roof is seen settling
//   view.filter = (room, piece) => bool           show only some pieces (the ROOM tool's ghost of a door or window)
//   view.movers = () => [{ x, z }, ...]           what walks or flies about (beasts, drones): a door swings open as one comes near
//   view.onDoor = (room, x, z, open) => ...       a leaf starts to swing (src/juice plays the hinge creak)
// A room staked out after the view's first frame drops its batter boards and stakes in from 0.3 m with a bounce.
// art-structures: the members come from the Blender shell kits (glbKit.ts: shell_<mat>.glb wall, roof and gable
// modules, shell_floor tiles, door / window / port fittings, the scaffold bays and the stockpile pallet); the code-built
// stand-ins draw a room until its model has arrived, and every room is rebuilt when one lands (glbRev).
import * as THREE from 'three';
import { matMaterial } from '../../gfx/mat';
import { GeoBuf } from './geo';
import { pileGeo } from '../../world/resources3d/piles';
import { meshesOf } from '../../world/resources3d/mats';
import { hash01 } from '../../core/rand';
import { boundsOf } from '../grid';
import { Build, shellKit, roofGeo, registerShellKit, type KitCtx, type KitMat, type Sub, type Leaf } from './kit';
import { glbShellKit, glbMods, glbRev, LOOKS } from './glbKit';
import { cloneGlb, loadGlb } from '../../models/glb';
import { CUT_WALL as CUT_W } from '../../pod/interior/cutaway';
import { plankKit } from './plank';
import { brickKit, sheetKit, concreteKit, steelKit } from './kits';
import type { Room, RoomSet } from '../rooms';
import type { OpeningKind } from '../shell';
import { CutState, cutMaterial, CUT_ROOF, CUT_WALL } from '../../pod/interior/cutaway';
import { juiceNow } from '../../ui/kit/juice';

registerShellKit('plank', glbShellKit(LOOKS.plank, plankKit));
registerShellKit('brick', glbShellKit(LOOKS.brick, brickKit));
registerShellKit('sheet_iron', glbShellKit(LOOKS.sheet_iron, sheetKit));
registerShellKit('concrete', glbShellKit(LOOKS.concrete, concreteKit));
registerShellKit('steel', glbShellKit(LOOKS.steel, steelKit));
/** start loading every shell model with the first view (the stand-ins draw until they land) */
let preloaded = false;
function preload() {
  if (preloaded) return;
  preloaded = true;
  for (const n of ['shell_plank', 'shell_brick', 'shell_sheet', 'shell_concrete', 'shell_steel', 'shell_floor', 'door_wood', 'door_steel', 'door_port', 'window_wood', 'window_steel', 'scaffold_bay']) glbMods(n);
  void loadGlb('scaffold_pallet');
}

const MATS = new Map<string, THREE.Material>();
const KIT_MATS_OF = (key: string): KitMat => shellKit('plank')?.mats[key] ?? {};
function kitMaterial(key: string, m: KitMat): THREE.Material {
  let x = MATS.get(key);
  if (x) return x;
  if (m.material) x = m.material;
  else {
    x = matMaterial(m.tex ?? 'concrete', { uv: 'uv', hd: m.hd ?? 2, color: m.color, transparent: m.transparent, opacity: m.opacity, flag: m.flag, depthWrite: m.transparent ? false : undefined });
    (x as THREE.MeshLambertMaterial).vertexColors = true;
  }
  MATS.set(key, x);
  return x;
}

const SLIDE_S = 0.25, STAGGER_S = 0.04;
const easeOutBack = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

interface SubState { sub: Sub; n: number; vis: boolean; t0: number; settled: boolean; /** falls in from above (site marks) */ drop?: boolean }
/** the site marks' fall, and the roof's settle: a dip and a spring back over half a second */
const DROP_M = 0.3, SETTLE_S = 0.55, CUT_HOLD_S = 1.6;
const settleDy = (t: number) => -0.085 * Math.sin(t * 22) * Math.exp(-t * 7.5);

class RoomView {
  group = new THREE.Group();
  private meshes = new Map<string, THREE.Mesh>();
  private base = new Map<string, Float32Array>();
  private subs: SubState[] = [];
  private byPiece = new Map<number, SubState[]>();
  private lastP: number[] = [];
  private dirty = new Map<string, [number, number]>();
  private pile: THREE.Group | null = null;
  private pileKey = '';
  rev = -1;
  /** the cutaway: its state and the cut variants of this room's materials */
  readonly cut = new CutState();
  private cutOn = false;
  private cutMats = new Map<string, THREE.Material>();
  constructor(public room: Room) { this.group.name = 'room' + room.id; }
  /** ease the cutaway; the meshes switch to their cut materials (and stop casting shadows) while it shows */
  updateCut(dt: number) {
    const b = boundsOf(this.room.outline);
    this.cut.floor = this.room.y; this.cut.centre.set(b.cx, b.cz);
    const on = this.cut.update(dt);
    if (on === this.cutOn) return;
    this.cutOn = on;
    const kit = shellKit(this.room.mat);
    for (const [key, m] of this.meshes) {
      const def = kit?.mats[key] ?? {};
      if (on) {
        let cm = this.cutMats.get(key);
        if (!cm) { cm = cutMaterial(m.material as THREE.Material, this.cut); this.cutMats.set(key, cm); }
        m.material = cm; m.castShadow = false;
      } else { m.material = kitMaterial(key, def); m.castShadow = def.shadow !== false; }
    }
    for (const l of this.leaves) for (const m of l.meshes) {
      const key = m.userData.leafKey as string, def = kit?.mats[key] ?? {};
      if (on) { let cm = this.cutMats.get(key); if (!cm) { cm = cutMaterial(kitMaterial(key, def), this.cut); this.cutMats.set(key, cm); } m.material = cm; m.castShadow = false; }
      else { m.material = kitMaterial(key, def); m.castShadow = def.shadow !== false; }
    }
  }

  build(animate: boolean) {
    this.clear();
    const room = this.room, plan = room.shell.plan, kit = shellKit(room.mat);
    if (!kit) return;
    const b = new Build(kit.mats);
    const opOn = new Map<number, OpeningKind>();
    for (const o of plan.openings) { const s = plan.segs.find((q) => q.key === o.seg); if (s) opOn.set(s.i, o.kind); }
    const c: KitCtx = { plan, y: room.y, mat: room.mat, openingOn: (i) => opOn.get(i) ?? null };
    try {
      kit.site(b, c);
      kit.scaffold?.(b, c);
      for (const p of plan.pieces) {
        const s = p.seg !== undefined ? plan.segs[p.seg] : null;
        if (p.kind === 'footing') kit.footing(b, c, p, s!);
        else if (p.kind === 'frame') kit.frame(b, c, p, s!);
        else if (p.kind === 'clad') kit.clad(b, c, p, s!);
        else if (p.kind === 'roof') kit.roof(b, c, p, roofGeo(plan.roofs[p.rect!], plan.outline.rects[p.rect!], room.mat === 'concrete' ? 0 : 30));
        else if (p.kind === 'floor') kit.floor(b, c, p, plan.outline.rects[p.rect!]);
        else kit.opening(b, c, p, s!, p.kind);
      }
    } catch (e) { console.error('rooms: kit', room.mat, e); }
    b.close();
    // what each vertex is to the cutaway: a roof, a wall (its outward normal), or kept (footings, floor, site marks)
    const cutOf = new Map<string, Float32Array>();
    for (const [key, buf] of b.bufs) if (buf.count) cutOf.set(key, new Float32Array(buf.count * 3));
    for (const sub of b.subs) {
      const p = plan.pieces[sub.piece];
      if (!p || p.kind === 'footing' || p.kind === 'floor') continue;
      const s = p.seg !== undefined ? plan.segs[p.seg] : null;
      const k = p.kind === 'roof' ? CUT_ROOF : CUT_WALL, nx = s?.nx ?? 0, nz = s?.nz ?? 0;
      for (const r of sub.ranges) { const a = cutOf.get(r.key); if (a) for (let v = r.a; v < r.b; v++) { a[v * 3] = k; a[v * 3 + 1] = nx; a[v * 3 + 2] = nz; } }
    }
    for (const [key, buf] of b.bufs) {
      if (!buf.count) continue;
      const geo = buf.build();
      const pos = geo.attributes.position as THREE.BufferAttribute;
      pos.setUsage(THREE.DynamicDrawUsage);
      this.base.set(key, (pos.array as Float32Array).slice());
      const ca = cutOf.get(key);
      if (ca && ca.length === pos.count * 3) geo.setAttribute('aCut', new THREE.BufferAttribute(ca, 3));
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const def = kit.mats[key] ?? {};
      const mesh = new THREE.Mesh(geo, kitMaterial(key, def));
      mesh.castShadow = def.shadow !== false; mesh.receiveShadow = true; mesh.name = key;
      this.meshes.set(key, mesh); this.group.add(mesh);
    }
    this.cutOn = false;
    this.buildLeaves(b.leaves);
    // every member starts hidden; the first update shows what is already laid (animated only if asked)
    for (const sub of b.subs) {
      const n = b.subs.filter((q) => q.piece === sub.piece).length;
      const st: SubState = { sub, n, vis: true, t0: 0, settled: true };
      this.subs.push(st);
      let l = this.byPiece.get(sub.piece);
      if (!l) this.byPiece.set(sub.piece, (l = []));
      l.push(st);
      this.collapse(st);
      st.vis = false;
    }
    this.lastP = plan.pieces.map(() => -1);
    this.siteVis = -1; this.scafVis = -1;
    this.flush();
    this.rev = room.rev;
    this.kitRev = glbRev;
    this.first = !animate;
  }
  kitRev = -1;

  // ---------------------------------------------------------------- door leaves (they swing on their hinge)
  private leaves: { piece: number; pivot: THREE.Group; meshes: THREE.Mesh[]; ang: number; goal: number; hold: number; swing: number; vis: boolean; t0: number; x: number; z: number; near?: boolean }[] = [];
  private buildLeaves(ls: Leaf[]) {
    for (const lf of ls) {
      const pivot = new THREE.Group();
      lf.M.decompose(pivot.position, pivot.quaternion, pivot.scale);
      pivot.userData.q0 = pivot.quaternion.clone();
      const meshes: THREE.Mesh[] = [];
      const p = this.room.shell.plan.pieces[lf.piece], s = p?.seg !== undefined ? this.room.shell.plan.segs[p.seg] : null;
      for (const so of lf.soups) {
        const g = new GeoBuf();
        g.tris(so.tri, new THREE.Matrix4(), 1);
        if (!g.count) continue;
        const geo = g.build();
        const ca = new Float32Array(g.count * 3);
        for (let v = 0; v < g.count; v++) { ca[v * 3] = CUT_W; ca[v * 3 + 1] = s?.nx ?? 0; ca[v * 3 + 2] = s?.nz ?? 0; }
        geo.setAttribute('aCut', new THREE.BufferAttribute(ca, 3));
        geo.computeBoundingSphere();
        const def = KIT_MATS_OF(so.key);
        const mesh = new THREE.Mesh(geo, kitMaterial(so.key, def));
        mesh.castShadow = def.shadow !== false; mesh.receiveShadow = true; mesh.name = so.key; mesh.userData.leafKey = so.key;
        pivot.add(mesh); meshes.push(mesh);
      }
      pivot.visible = false;
      this.group.add(pivot);
      const w = new THREE.Vector3(0.4, 0, 0).applyMatrix4(lf.M);
      this.leaves.push({ piece: lf.piece, pivot, meshes, ang: 0, goal: 0, hold: 0, swing: lf.swing, vis: false, t0: 0, x: w.x, z: w.z, near: false });
    }
  }
  /** show the leaves of laid doors (dropping in), swing them toward open when a mover is near */
  private updateLeaves(now: number, dt: number, movers: { x: number; z: number }[] | null, filter?: ((room: Room, piece: number) => boolean) | null, door?: ((x: number, z: number, open: boolean) => void) | null) {
    for (const l of this.leaves) {
      const want = (!filter || filter(this.room, l.piece)) && this.room.shell.progress(l.piece) >= 1 - 1e-6;
      if (want !== l.vis) { l.vis = want; l.pivot.visible = want; l.t0 = this.first ? now - 1 : now; }
      if (!want) continue;
      const e = Math.min(1, (now - l.t0) / SLIDE_S);
      l.pivot.children.forEach((m) => { m.position.y = -0.3 * (1 - easeOutBack(e)); });
      let near = false;
      if (movers) for (const m of movers) if ((m.x - l.x) ** 2 + (m.z - l.z) ** 2 < 2.2 * 2.2) { near = true; break; }
      // the hinge creaks as the leaf starts to swing (juice: RoomsView.onDoor)
      if (near !== l.near) { l.near = near; if (door && !this.first && (near || l.ang > 0.4)) door(l.x, l.z, near); }
      l.goal = near ? 1.35 : 1.35 * l.hold;
      const k = 1 - Math.exp(-dt * (near ? 5 : 2.5));
      l.ang += (l.goal - l.ang) * k;
      l.pivot.quaternion.copy(this.leafQ(l));
    }
  }
  private leafQ(l: { pivot: THREE.Group; ang: number; swing: number }) {
    const base = (l.pivot.userData.q0 as THREE.Quaternion | undefined) ?? (l.pivot.userData.q0 = l.pivot.quaternion.clone());
    return base.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -l.ang * l.swing));
  }
  /** swing a door open (QA): every leaf of this room toward `k` (0 shut .. 1 open) at once */
  /** QA: hold every door leaf open by k (0 shut .. 1 wide; movers still open them) */
  openDoors(k: number) { for (const l of this.leaves) { l.hold = k; l.ang = 1.35 * k; l.pivot.quaternion.copy(this.leafQ(l)); } }
  private first = false;
  private siteVis = -1;
  private scafVis = -1;
  private lastNow = 0;

  private touch(key: string, a: number, b: number) {
    const d = this.dirty.get(key);
    if (!d) this.dirty.set(key, [a, b]); else { d[0] = Math.min(d[0], a); d[1] = Math.max(d[1], b); }
  }
  private collapse(st: SubState) {
    for (const r of st.sub.ranges) {
      const m = this.meshes.get(r.key); if (!m) continue;
      const arr = (m.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array, base = this.base.get(r.key)!;
      const x = base[r.a * 3], y = base[r.a * 3 + 1], z = base[r.a * 3 + 2];
      for (let v = r.a; v < r.b; v++) { arr[v * 3] = x; arr[v * 3 + 1] = y; arr[v * 3 + 2] = z; }
      this.touch(r.key, r.a, r.b);
    }
  }
  private place(st: SubState, dy: number) {
    for (const r of st.sub.ranges) {
      const m = this.meshes.get(r.key); if (!m) continue;
      const arr = (m.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array, base = this.base.get(r.key)!;
      for (let v = r.a * 3; v < r.b * 3; v += 3) { arr[v] = base[v]; arr[v + 1] = base[v + 1] + dy; arr[v + 2] = base[v + 2]; }
      this.touch(r.key, r.a, r.b);
    }
  }
  private flush() {
    for (const [key, [a, b]] of this.dirty) {
      const m = this.meshes.get(key); if (!m) continue;
      const attr = m.geometry.attributes.position as THREE.BufferAttribute;
      attr.clearUpdateRanges(); attr.addUpdateRange(a * 3, (b - a) * 3); attr.needsUpdate = true;
    }
    this.dirty.clear();
  }

  /** the roof's settle (performance.now() / 1000 when it started; -1 none) */
  settleT0 = -1;
  /** the cutaway asked for; a completion holds it shut until the roof has settled and been seen (CUT_HOLD_S) */
  cutWant = false; cutHoldTo = 0;
  /** reveal / hide members for the shell's progress; returns the members that appeared this frame */
  update(now: number, onAppear?: (st: Sub) => void, filter?: ((room: Room, piece: number) => boolean) | null, movers?: { x: number; z: number }[] | null, door?: ((x: number, z: number, open: boolean) => void) | null) {
    const sh = this.room.shell, plan = sh.plan;
    const animate = !this.first;
    const dt = this.lastNow ? Math.min(0.1, Math.max(0, now - this.lastNow)) : 0; this.lastNow = now;
    this.updateLeaves(now, dt, movers ?? null, filter, door);
    // the scaffold: up while the frame, cladding and roof go up (stages 2..4), struck for the finish
    const si = sh.stageIndex(), scaf = si >= 2 && si <= 4 && !filter ? 1 : 0;
    if (scaf !== this.scafVis) {
      this.scafVis = scaf;
      for (const st of this.byPiece.get(-2) ?? []) {
        st.vis = !!scaf;
        if (!scaf) { this.collapse(st); st.settled = true; }
        else if (animate) { st.t0 = now + hash01(st.sub.seed) * 0.35; st.settled = false; st.drop = true; }
        else this.place(st, 0);
      }
    }
    // the site markers: up until the cladding starts (a new stake-out's fall in, staggered)
    const site = sh.stageIndex() < 3 && (!filter || filter(this.room, -1)) ? 1 : 0;
    if (site !== this.siteVis) {
      this.siteVis = site;
      for (const st of this.byPiece.get(-1) ?? []) {
        st.vis = !!site;
        if (!site) { this.collapse(st); st.settled = true; }
        else if (animate) { st.t0 = now + hash01(st.sub.seed) * 0.22; st.settled = false; st.drop = true; }
        else this.place(st, 0);
      }
    }
    for (let i = 0; i < plan.pieces.length; i++) {
      const pr = filter && !filter(this.room, i) ? 0 : sh.progress(i);
      if (pr === this.lastP[i]) continue;
      this.lastP[i] = pr;
      for (const st of this.byPiece.get(i) ?? []) {
        const want = pr >= 1 - 1e-6 || pr >= (st.sub.k + 0.5) / st.n;
        if (want === st.vis) continue;
        st.vis = want;
        if (!want) { this.collapse(st); st.settled = true; continue; }
        if (!animate || st.sub.slide <= 0) { this.place(st, 0); st.settled = true; }
        else { st.t0 = now + hash01(st.sub.seed) * STAGGER_S; st.settled = false; }
        onAppear?.(st.sub);
      }
    }
    // members sliding up
    for (const st of this.subs) {
      if (st.settled || !st.vis) continue;
      const e = (now - st.t0) / SLIDE_S;
      if (e < 0) continue;
      if (e >= 1) { this.place(st, 0); st.settled = true; st.drop = false; continue; }
      this.place(st, st.drop ? DROP_M * (1 - easeOutBack(e)) : -st.sub.slide * (1 - easeOutBack(e)));
    }
    // the roof settling (a finished room)
    if (this.settleT0 >= 0) {
      const t = now - this.settleT0, end = t >= SETTLE_S;
      for (const st of this.subs) if (st.vis && st.settled && plan.pieces[st.sub.piece]?.kind === 'roof') this.place(st, end ? 0 : settleDy(t));
      if (end) this.settleT0 = -1;
    }
    if (this.cutHoldTo && now >= this.cutHoldTo) { this.cutHoldTo = 0; this.cut.goal = this.cutWant ? 1 : 0; }
    this.first = false;
    this.flush();
    this.syncPile();
  }
  /** is anything still sliding */
  get busy() { return this.subs.some((s) => s.vis && !s.settled); }

  /** the delivered, unlaid items: a pile per item a metre outside the first wall */
  private syncPile() {
    const stock = this.room.shell.stock(), key = JSON.stringify(stock);
    if (key === this.pileKey) return;
    this.pileKey = key;
    if (this.pile) { this.group.remove(this.pile); this.pile = null; }
    const ids = Object.keys(stock);
    if (!ids.length) return;
    const b = boundsOf(this.room.outline), g = new THREE.Group();
    ids.forEach((id, j) => {
      try {
        const m = meshesOf(pileGeo(id, Math.min(40, stock[id]), 3 + j));
        // on a timber pallet (the site's stockpile marker), clear of the scaffold
        const pal = cloneGlb('scaffold_pallet');
        const px = b.x0 + 0.7 + j * 1.5, pz = b.z0 - 2.1, rot = 0.15 + j * 0.4;
        if (pal) { pal.position.set(px, this.room.y, pz); pal.rotation.y = rot; g.add(pal); }
        m.position.set(px, this.room.y + (pal ? 0.15 : 0), pz);
        m.rotation.y = rot;
        g.add(m);
      } catch (e) { void e; }
    });
    this.pile = g; this.group.add(g);
  }

  clear() {
    for (const l of this.leaves) { for (const m of l.meshes) m.geometry.dispose(); l.pivot.removeFromParent(); }
    this.leaves = [];
    for (const m of this.cutMats.values()) m.dispose();
    this.cutMats.clear();
    for (const m of this.meshes.values()) { m.geometry.dispose(); this.group.remove(m); }
    this.meshes.clear(); this.base.clear(); this.subs = []; this.byPiece.clear(); this.dirty.clear();
  }
  dispose() { this.clear(); if (this.pile) this.group.remove(this.pile); this.group.removeFromParent(); }
}

export class RoomsView {
  readonly group = new THREE.Group();
  private views = new Map<number, RoomView>();
  /** a member appeared (room, sub-piece): sound and dust hooks */
  onPiece: ((room: Room, sub: Sub) => void) | null = null;
  /** animate members that are already laid when a room first shows (false: loaded saves pop in settled) */
  animateExisting = false;
  /** show only these pieces (-1: the site marks) of each room (the ROOM tool's ghosts); null shows the shell's progress */
  filter: ((room: Room, piece: number) => boolean) | null = null;
  /** what walks or flies about (beasts, drones): a door swings open as one comes within 2.2 m of it */
  movers: (() => Iterable<{ x: number; z: number }>) | null = null;
  /** a door leaf starts to swing open (a mover came near) or shut (src/juice: the hinge's recorded creak) */
  onDoor: ((room: Room, x: number, z: number, open: boolean) => void) | null = null;
  /** rooms seen at the first frame are the loaded ones; a room added after it is staked out now (its marks fall in) */
  private ready = false;
  constructor(parent: THREE.Object3D, public rooms: RoomSet) { this.group.name = 'rooms'; parent.add(this.group); preload(); }
  private lastNow = 0;
  /** the cutaway on a room (eased): its roof fades to 15%, the walls on the camera's side drop to 1 m */
  cutaway(id: number, on: boolean) { const v = this.views.get(id); if (v) { v.cutWant = on; if (!v.cutHoldTo) v.cut.goal = on ? 1 : 0; } }
  /** how far a room's cutaway is (0..1) */
  cutK(id: number) { return this.views.get(id)?.cut.k ?? 0; }
  update(now = juiceNow() / 1000) {
    const dt = this.lastNow ? Math.min(0.1, Math.max(0, now - this.lastNow)) : 0; this.lastNow = now;
    for (const [id, v] of this.views) if (!this.rooms.byId(id)) { v.dispose(); this.views.delete(id); }
    let mv: { x: number; z: number }[] | null = null;
    try { mv = this.movers ? [...this.movers()] : null; } catch { mv = null; }
    for (const r of this.rooms.list) {
      let v = this.views.get(r.id);
      if (!v) { v = new RoomView(r); this.views.set(r.id, v); this.group.add(v.group); v.build(this.animateExisting || this.ready); }
      else if (v.rev !== r.rev || v.room !== r || v.kitRev !== glbRev) { v.room = r; v.build(false); }
      v.update(now, this.onPiece ? (s) => this.onPiece!(r, s) : undefined, this.filter, mv, this.onDoor ? (x, z, open) => this.onDoor!(r, x, z, open) : null);
      v.updateCut(dt);
    }
    this.ready = true;
  }
  /** the finished roof settles: a 5 cm dip and a spring back */
  /** the completion: the roof dips and springs back, and a cutaway (zoomed in on it) waits until that has been seen */
  settle(id: number) { const v = this.views.get(id); if (v) { const now = this.lastNow || juiceNow() / 1000; v.settleT0 = now; v.cutHoldTo = now + CUT_HOLD_S; v.cut.goal = 0; } }
  roomGroup(id: number): THREE.Group | null { return this.views.get(id)?.group ?? null; }
  /** QA: swing every door of a room to `k` (0 shut, 1 open) */
  openDoors(id: number, k: number) { this.views.get(id)?.openDoors(k); }
  get busy() { for (const v of this.views.values()) if (v.busy) return true; return false; }
  dispose() { for (const v of this.views.values()) v.dispose(); this.views.clear(); this.group.removeFromParent(); }
}
