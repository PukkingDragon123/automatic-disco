// SHIP TYCOON v8 · how the decks show their state in the 3D cutaway. A SEALED deck is a dark silhouette of itself (a
// smoked prism over the room that flickers with the emergency light), its bulkhead leaf shut across the door with a
// red lamp blinking over it, hazard tape crossed on the corridor side, and wreckage on the deck in front (gone once
// salvaged). Opening one plays the leaf winching up, the tape snapping, dust and sparks, the lights stuttering on.
// LEVELS show: level 2 hangs a cable tray with an LED strip on the far wall, level 3 a second tray, a pipe run and
// status lamps; every MODULE is a wall unit with a lit window in its colour. ALERTS: fire (flames, smoke, an orange
// flicker), a breach (vapour jetting from the hull, a red pulse), a fault (sparks, an amber lamp); crew at work throw
// welding sparks. Everything is built from the hub's own library materials and freed with the hub's bin.
import * as THREE from 'three';
import type { ShipHub } from '../base/hub';
import { box, cyl, V3 } from '../base/kit';
import { ROOMS, WALL_H, CUT_H, CORRIDOR, type RoomId } from '../base/layout';
import { hazardTex } from '../base/tex';
import { gbuf } from '../../gfx/gbuf';
import { SEC_IDS, MOD, type SecId } from './data';
import type { Tycoon } from './state';
import { csfx } from '../../ui/cineAudio';
import { uiSfx } from '../../ui/kit/sound';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const h1 = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

/** where a section's door is, which way is into the corridor, how tall the opening is */
export function doorOf(id: SecId): { p: THREE.Vector3; out: THREE.Vector3; along: THREE.Vector3; w: number; h: number } {
  if (id === 'corridor') { const d = doorOf('lab'); return { ...d, out: d.out.clone().negate(), p: d.p.clone() }; }
  if (id === 'bridge') return { p: V(0, 0, 12), out: V(0, 0, -1), along: V(1, 0, 0), w: 1.5, h: 2.3 };
  const r = ROOMS[id], port = r.x1 <= 0, z = r.spots.door.p[2];
  return { p: V(port ? r.x1 : r.x0, 0, z), out: V(port ? 1 : -1, 0, 0), along: V(0, 0, 1), w: 1.3, h: port ? 2.3 : CUT_H };
}
/** where a crew member stands to work on a sealed section (in the corridor at its door; the corridor from the lab) */
export function workSpot(id: SecId): { p: THREE.Vector3; facing: number; room: RoomId } {
  const d = doorOf(id);
  if (id === 'corridor') { const p = d.p.clone().addScaledVector(d.out, 0.75); return { p, facing: Math.atan2(-d.out.x, -d.out.z), room: 'lab' }; }
  const p = d.p.clone().addScaledVector(d.out, 0.75);
  const nearest = (['lab', 'medbay', 'core', 'mess'] as RoomId[]).reduce((a, b) => (Math.abs(ROOMS[b].spots.door.p[2] - p.z) < Math.abs(ROOMS[a].spots.door.p[2] - p.z) ? b : a));
  return { p, facing: Math.atan2(-d.out.x, -d.out.z), room: id === 'bridge' ? 'bridge' : nearest };
}
/** the floor plan of a section (the bridge narrows to the bow) */
function plan(id: SecId): [number, number][] {
  if (id === 'corridor') return [[CORRIDOR.x0, CORRIDOR.z0], [CORRIDOR.x1, CORRIDOR.z0], [CORRIDOR.x1, CORRIDOR.z1], [CORRIDOR.x0, CORRIDOR.z1]];
  if (id === 'bridge') return [[-6, 12], [6, 12], [6, 15], [3.6, 18.5], [-3.6, 18.5], [-6, 15]];
  const r = ROOMS[id]; return [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]];
}
export function secCentre(id: SecId) { const p = plan(id); const c = V(); for (const [x, z] of p) c.add(V(x, 0, z)); return c.multiplyScalar(1 / p.length); }
/** a point over the section for its plate (the far side of the room, a little above the walls) */
export function secTop(id: SecId) { const c = secCentre(id); if (id === 'corridor') return c.setY(1.4).setZ(-1); return c.setY(WALL_H + 0.4); }

interface Seal { id: SecId; root: THREE.Group; smoke: THREE.Mesh; sm: THREE.MeshBasicMaterial; leaf: THREE.Mesh; lamp: THREE.Mesh; lm: THREE.MeshBasicMaterial; tape: THREE.Mesh[]; debris: THREE.Group; k: number; goal: number; flick: number; anim: number; salv: boolean }
interface Fx { id: number; sec: SecId; kind: 'fire' | 'breach' | 'fault'; light: THREE.PointLight; t: number; at: THREE.Vector3; n: THREE.Vector3 }
const NP = 420;

export class Looks {
  private seals = new Map<SecId, Seal>();
  private dress = new Map<SecId, { key: string; g: THREE.Group }>();
  private fx = new Map<number, Fx>();
  private root = new THREE.Group();
  private pts: THREE.Points; private pp: Float32Array; private pc: Float32Array; private pv: Float32Array; private pl: Float32Array; private pn = 0;
  private haz: THREE.Material; private gun: THREE.Material; private dark: THREE.Material; private rust: THREE.Material; private steel: THREE.Material; private tray: THREE.Material;
  private t = 0;
  /** extra light per room the hub multiplies its lamp by (sealed decks go dark, fires flicker) */
  readonly lightK = new Map<RoomId, number>();
  /** an invisible pick box over the corridor (the hub's own picks are the rooms) */
  readonly corridorPick: THREE.Mesh;
  constructor(readonly hub: ShipHub, readonly ty: Tycoon) {
    const M = hub.M, bin = hub.bin;
    this.root.name = 'tycoon-looks'; hub.scene.add(this.root);
    this.haz = M.get('ty-haz', { map: hazardTex(), rough: 0.6 });
    this.gun = M.pbr('ty-gun', { lib: 'metal_anodised_grey', rough: 0.55, metal: 0.6, env: M.env, envK: 0.6 });
    this.steel = M.pbr('ty-steel', { lib: 'metal_brushed', rough: 0.4, metal: 0.8, env: M.env, envK: 0.8 });
    this.dark = M.get('ty-dark', { color: 0x23272b, rough: 0.8 });
    this.rust = M.get('ty-rust', { color: 0x6a4630, rough: 0.9 });
    this.tray = M.get('ty-tray', { color: 0x3a4248, rough: 0.6 });
    // the particles: flames, smoke, sparks, vapour (one additive cloud)
    const g = new THREE.BufferGeometry();
    this.pp = new Float32Array(NP * 3); this.pc = new Float32Array(NP * 3); this.pv = new Float32Array(NP * 3); this.pl = new Float32Array(NP * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.pc, 3)); bin.g(g);
    const pm = new THREE.PointsMaterial({ size: 0.16, map: blob(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    gbuf(pm, 0); bin.m(pm);
    this.pts = new THREE.Points(g, pm); this.pts.frustumCulled = false; this.pts.renderOrder = 8; this.root.add(this.pts);
    for (let i = 0; i < NP; i++) this.pp[i * 3 + 1] = -999;
    const cp = new THREE.Mesh(bin.g(new THREE.BoxGeometry(CORRIDOR.x1 - CORRIDOR.x0, 2.4, CORRIDOR.z1 - CORRIDOR.z0)), bin.m(new THREE.MeshBasicMaterial({ visible: false })));
    cp.position.set(0, 1.2, (CORRIDOR.z0 + CORRIDOR.z1) / 2); cp.userData.sec = 'corridor'; this.root.add(cp); this.corridorPick = cp;
    for (const id of SEC_IDS) this.makeSeal(id);
    this.sync(true);
  }

  // ---------------------------------------------------------------- sealed decks
  private makeSeal(id: SecId) {
    const M = this.hub.M, bin = this.hub.bin;
    const root = new THREE.Group(); root.name = 'seal:' + id; this.root.add(root);
    const pl = plan(id), H = id === 'corridor' ? 2.5 : WALL_H + 0.06;
    const sh = new THREE.Shape(pl.map(([x, z]) => new THREE.Vector2(x + (x < 0 ? 0.02 : -0.02), -z)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: false }); g.rotateX(-Math.PI / 2); bin.g(g);
    const sm = new THREE.MeshBasicMaterial({ color: 0x03050a, transparent: true, opacity: 0, depthWrite: false }); gbuf(sm, 0); bin.m(sm);
    const smoke = new THREE.Mesh(g, sm); smoke.renderOrder = 6; smoke.visible = false; root.add(smoke);
    // the bulkhead leaf shut across the door, hazard edges, the red lamp over it
    const d = doorOf(id === 'corridor' ? 'lab' : id);
    const ry = Math.atan2(d.along.x, d.along.z);
    const leaf = new THREE.Mesh(bin.g(box(0.1, d.h - 0.04, d.w - 0.04, 0.01)), this.gun);
    leaf.position.copy(d.p).setY((d.h - 0.04) / 2); leaf.userData.y0 = (d.h - 0.04) / 2; leaf.rotation.y = ry; leaf.castShadow = true; root.add(leaf);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(bin.g(box(0.11, d.h - 0.1, 0.1)), this.haz); e.position.set(0, 0, s * (d.w / 2 - 0.08)); leaf.add(e); }
    const win = new THREE.Mesh(bin.g(box(0.115, 0.16, d.w * 0.5)), this.dark); win.position.y = d.h * 0.18; leaf.add(win);
    const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3020) }); gbuf(lm, 1); bin.m(lm);
    const lamp = new THREE.Mesh(bin.g(box(0.1, 0.1, 0.22)), lm); lamp.position.copy(d.p).addScaledVector(id === 'corridor' ? d.out.clone().negate() : d.out, 0.12).setY(Math.min(d.h + 0.12, WALL_H - 0.1)); lamp.rotation.y = ry; root.add(lamp);
    // hazard tape crossed over the doorway on the corridor side
    const tape: THREE.Mesh[] = [];
    const tg = bin.g(box(0.015, 0.09, Math.hypot(d.w, d.h * 0.8) * 0.98));
    const side = id === 'corridor' ? d.out.clone().negate() : d.out;
    for (const s of [-1, 1]) {
      const t = new THREE.Mesh(tg, this.haz); t.position.copy(d.p).addScaledVector(side, 0.14).setY(d.h * 0.45); t.rotation.set(0, ry, 0);
      t.rotateX(s * Math.atan2(d.h * 0.8, d.w)); root.add(t); tape.push(t);
    }
    // wreckage on the deck in front: a sprung wall panel, a cable loop, a dented crate, a pipe length
    const debris = new THREE.Group(); root.add(debris);
    if (id !== 'corridor') {
      const o = d.p.clone().addScaledVector(side, 0.55);
      const k = SEC_IDS.indexOf(id);
      const put = (m: THREE.Mesh, a: number, b: number, y: number, rx: number, ryy: number, rz: number) => { m.position.copy(o).addScaledVector(d.along, a).addScaledVector(side, b).setY(y); m.rotation.set(rx, ryy, rz); m.castShadow = true; debris.add(m); };
      put(new THREE.Mesh(bin.g(box(0.9, 0.04, 0.6, 0.005)), this.steel), -0.35 + h1(k) * 0.2, 0.05, 0.1, 0.3, h1(k, 2) * 2, 0.25);
      put(new THREE.Mesh(bin.g(box(0.42, 0.34, 0.42, 0.02)), M.get('ty-crate', { color: 0x5a6a3a, rough: 0.8 })), 0.45, 0.25, 0.17, 0, h1(k, 3), 0.12);
      put(new THREE.Mesh(bin.g(cyl(0.05, 0.05, 1.1, 8)), this.rust), 0.05, 0.42, 0.06, 0, h1(k, 4) * 3, Math.PI / 2);
      put(new THREE.Mesh(bin.g(box(0.3, 0.08, 0.22)), this.dark), -0.1, -0.15, 0.04, 0, h1(k, 5), 0);
    }
    this.seals.set(id, { id, root, smoke, sm, leaf, lamp, lm, tape, debris, k: 0, goal: 0, flick: 0, anim: 0, salv: false });
  }
  /** match the tycoon: sealed decks dark (instant on load), dressing for levels and modules */
  /** the lockdown sequence is running (sync leaves the seals alone) */
  private seq = false;
  sync(instant = false) {
    for (const id of SEC_IDS) {
      if (this.seq) { if (id !== 'corridor') this.dressRoom(id as RoomId); continue; }
      const s = this.seals.get(id)!, sealed = this.ty.sealed(id);
      const corridorBlock = id === 'corridor' && sealed;
      s.goal = sealed ? 1 : 0;
      if (instant) { s.k = s.goal; this.applySeal(s); }
      if (s.anim === 0) { s.lamp.visible = sealed; for (const t of s.tape) t.visible = sealed; }
      s.root.visible = sealed || s.k > 0.01 || s.anim > 0;
      s.debris.visible = sealed && !this.ty.sec(id).salvaged;
      void corridorBlock;
      if (id !== 'corridor') this.dressRoom(id as RoomId);
    }
  }
  private applySeal(s: Seal) {
    const k = s.k;
    s.smoke.visible = k > 0.01; s.sm.opacity = 0.9 * k;
    s.leaf.visible = k > 0.01 || s.anim > 0; s.lamp.visible = s.goal > 0.5;
    for (const t of s.tape) t.visible = s.goal > 0.5;
    if (s.id !== 'corridor') this.lightK.set(s.id as RoomId, 1 - 0.94 * k);
  }
  /** the lockdown: every deck but the lab goes dark one after another, the leaves slam down */
  async lockdown() {
    const order = SEC_IDS.filter((id) => id !== 'lab');
    this.seq = true;
    for (const s of this.seals.values()) { s.goal = 0; s.k = 0; this.applySeal(s); s.root.visible = false; }
    for (let i = 0; i < order.length; i++) {
      const s = this.seals.get(order[i])!;
      s.root.visible = true; s.goal = 1; s.anim = -1;
      s.leaf.position.y = 3.2; s.debris.visible = !this.ty.sec(order[i]).salvaged;
      uiSfx('slam', 0.55, 0.85 + i * 0.03); if (i % 2 === 0) csfx('clamp', 0.5);
      { const d = doorOf(order[i]); for (let k = 0; k < 18; k++) this.spark(d.p.clone().setY(0.3 + Math.random() * 1.8), V((Math.random() - 0.5) * 2.4, Math.random() * 2, (Math.random() - 0.5) * 2.4), k % 3 ? 0xffc060 : 0x8a8478, 0.5); }
      await new Promise((r) => setTimeout(r, 360));
    }
    for (const s of this.seals.values()) s.anim = 0;
    this.seq = false; this.sync();
  }
  /** a deck opens: the leaf winches up, the tape snaps, the dust, the lights stutter on */
  open(id: SecId) {
    const s = this.seals.get(id); if (!s) return;
    s.goal = 0; s.anim = 2.4; s.flick = 0;
    const d = doorOf(id);
    csfx('servo', 0.7); uiSfx('winch', 0.6); setTimeout(() => { uiSfx('metal', 0.5); csfx('steam', 0.5); }, 700);
    for (let i = 0; i < 24; i++) this.spark(d.p.clone().setY(0.2 + Math.random() * 0.4), V((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 1.6), 0x9a9286, 1.4);
    for (let i = 0; i < 40; i++) this.spark(d.p.clone().setY(0.5 + Math.random() * 1.6), V((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3), 0xffd080, 0.6);
  }

  // ---------------------------------------------------------------- levels and modules (on the far walls)
  private dressRoom(id: RoomId) {
    const st = this.ty.sec(id), key = st.open ? `${st.lvl}|${st.mods.join(',')}` : 'x';
    const cur = this.dress.get(id); if (cur?.key === key) return;
    if (cur) { cur.g.removeFromParent(); cur.g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.own) m.geometry.dispose(); }); }
    const g = new THREE.Group(); g.name = 'dress:' + id;
    this.dress.set(id, { key, g });
    if (!st.open) return;
    const r = ROOMS[id], bridge = id === 'bridge';
    // the far wall: +z (bow side) for the rooms, the starboard wall for the bridge
    const wall = bridge ? { a: V(5.88, 0, 12.3), b: V(5.88, 0, 14.7), n: V(-1, 0, 0) } : { a: V(r.x0 + 0.3, 0, r.z1 - 0.1), b: V(r.x1 - 0.3, 0, r.z1 - 0.1), n: V(0, 0, -1) };
    const side = bridge ? null : r.x0 >= 0 ? { a: V(r.x1 - 0.33, 0, r.z0 + 0.4), b: V(r.x1 - 0.33, 0, r.z1 - 0.4), n: V(-1, 0, 0) } : { a: V(r.x1 - 0.1, 0, r.z0 + 0.4), b: V(r.x1 - 0.1, 0, r.z1 - 0.4), n: V(-1, 0, 0) };
    const own = (m: THREE.Mesh) => { m.userData.own = true; m.castShadow = false; g.add(m); return m; };
    const run = (w: { a: THREE.Vector3; b: THREE.Vector3; n: THREE.Vector3 }, y: number, led: number) => {
      const L = w.a.distanceTo(w.b), mid = w.a.clone().add(w.b).multiplyScalar(0.5), ry = Math.atan2(w.b.x - w.a.x, w.b.z - w.a.z);
      const t = own(new THREE.Mesh(box(0.22, 0.05, L, 0.005), this.tray)); t.position.copy(mid).addScaledVector(w.n, 0.12).setY(y); t.rotation.y = ry;
      for (let i = 0; i < 3; i++) { const c = own(new THREE.Mesh(cyl(0.018, 0.018, L, 6), this.dark)); c.position.copy(mid).addScaledVector(w.n, 0.06 + i * 0.05).setY(y + 0.045); c.rotation.set(Math.PI / 2, ry, 0, 'YXZ'); }
      const lm = this.hub.M.glow('ty-led' + led.toString(16), led, 1.8);
      const l = own(new THREE.Mesh(box(0.02, 0.02, L - 0.2), lm)); l.position.copy(mid).addScaledVector(w.n, 0.22).setY(y - 0.03); l.rotation.y = ry;
      for (let s = 0.15; s < L; s += 1.1) { const p = w.a.clone().lerp(w.b, s / L); const h = own(new THREE.Mesh(box(0.04, 0.3, 0.04), this.gun)); h.position.copy(p).addScaledVector(w.n, 0.04).setY(y + 0.15); h.rotation.y = ry; }
    };
    if (st.lvl >= 2) run(wall, 3.08, 0xffc070);
    if (st.lvl >= 3) {
      if (side) run(side, 3.08, 0x7ae0ff);
      const L = wall.a.distanceTo(wall.b), ry = Math.atan2(wall.b.x - wall.a.x, wall.b.z - wall.a.z), mid = wall.a.clone().add(wall.b).multiplyScalar(0.5);
      const p = own(new THREE.Mesh(cyl(0.06, 0.06, L, 10), this.steel)); p.position.copy(mid).addScaledVector(wall.n, 0.1).setY(2.82); p.rotation.set(Math.PI / 2, ry, 0, 'YXZ');
      for (let i = 0; i < 6; i++) { const q = wall.a.clone().lerp(wall.b, (i + 0.5) / 6); const lm = this.hub.M.glow('ty-st' + (i % 3), [0x4cff78, 0x4cff78, 0xffb02a][i % 3], 2.2); const l = own(new THREE.Mesh(box(0.05, 0.05, 0.05), lm)); l.position.copy(q).addScaledVector(wall.n, 0.06).setY(2.98); l.userData.blink = i; }
    }
    // the modules: wall units in a row under the tray, each with its lit window
    st.mods.forEach((m, i) => {
      const n = Math.max(3, st.mods.length), q = wall.a.clone().lerp(wall.b, (i + 0.5) / n), ry = Math.atan2(wall.n.x, wall.n.z);
      const u = new THREE.Group(); u.position.copy(q).addScaledVector(wall.n, 0.12).setY(2.5); u.rotation.y = ry; g.add(u);
      const b = new THREE.Mesh(box(0.56, 0.5, 0.2, 0.02), this.gun); b.userData.own = true; u.add(b);
      const wm = this.hub.M.glow('ty-mod' + m, MOD[m].col, 1.4);
      const w = new THREE.Mesh(box(0.34, 0.2, 0.02), wm); w.userData.own = true; w.position.set(-0.06, 0.06, 0.1); u.add(w);
      const k = new THREE.Mesh(box(0.08, 0.08, 0.03), this.haz); k.userData.own = true; k.position.set(0.2, -0.14, 0.1); u.add(k);
      for (const x of [-0.2, 0.2]) { const c = new THREE.Mesh(cyl(0.02, 0.02, 0.36, 6), this.dark); c.userData.own = true; c.position.set(x, 0.42, -0.04); u.add(c); }
      u.userData.pop = 1;
    });
    this.root.add(g);
  }

  // ---------------------------------------------------------------- alerts and work
  private spark(p: THREE.Vector3, v: THREE.Vector3, col: number, life: number) {
    const i = this.pn++ % NP, c = new THREE.Color(col);
    this.pp.set([p.x, p.y, p.z], i * 3); this.pv.set([v.x, v.y, v.z], i * 3); this.pc.set([c.r, c.g, c.b], i * 3);
    this.pl[i * 2] = life; this.pl[i * 2 + 1] = life;
  }
  private fxFor(id: number, sec: SecId, kind: Fx['kind']) {
    let f = this.fx.get(id); if (f) return f;
    const c = secCentre(sec), col = kind === 'fire' ? 0xff7020 : kind === 'breach' ? 0xff3030 : 0xffb020;
    const light = new THREE.PointLight(col, 0, 7, 1.4); light.position.copy(c).setY(1.6); this.root.add(light);
    // a breach vents from the hull wall; a fire burns low near the middle; a fault sparks at the far wall
    const r = sec !== 'corridor' ? ROOMS[sec as RoomId] : null;
    const at = r ? (kind === 'breach' ? V(r.x0 < 0 ? r.x0 + 0.3 : r.x1 - 0.3, 1.5, (r.z0 + r.z1) / 2 + 0.6) : kind === 'fault' ? V((r.x0 + r.x1) / 2, 2.2, r.z1 - 0.3) : c.clone().setY(0.2)) : c.clone();
    const n = r && kind === 'breach' ? V(r.x0 < 0 ? 1 : -1, 0, 0) : V(0, 1, 0);
    f = { id, sec, kind, light, t: 0, at, n }; this.fx.set(id, f);
    if (kind === 'fire') csfx('steam', 0.4); if (kind === 'breach') csfx('klaxon', 0.4);
    return f;
  }
  update(dt: number, t: number) {
    this.t += dt;
    // seals: fade, flicker, the leaf winch, the tape snapping away
    for (const s of this.seals.values()) {
      if (s.anim > 0) {
        s.anim = Math.max(0, s.anim - dt);
        const u = 1 - s.anim / 2.4;
        s.leaf.position.y = (s.leaf.userData.y0 as number) + u * u * 2.8; s.leaf.visible = u < 0.9;
        // the lights stutter on: the smoke drops away in steps
        s.k = u < 0.25 ? 1 : u < 0.35 ? 0.3 : u < 0.45 ? 0.8 : u < 0.6 ? 0.15 : u < 0.68 ? 0.5 : Math.max(0, 1 - u) * 0.6;
        for (const [i, tp] of s.tape.entries()) { tp.visible = u < 0.6; tp.position.y -= dt * (1 + i); tp.rotation.z += dt * (i ? 4 : -4); }
        s.debris.visible = false;
        if (s.anim === 0) { s.k = 0; s.root.visible = false; for (const tp of s.tape) tp.visible = false; }
        this.applySealK(s);
        continue;
      }
      if (s.anim < 0) { // slamming down (the lockdown)
        s.leaf.position.y = Math.max(s.leaf.userData.y0 as number, s.leaf.position.y - dt * 14);
        s.k = Math.min(1, s.k + dt * 4); this.applySealK(s); continue;
      }
      if (Math.abs(s.k - s.goal) > 0.001) { s.k += Math.sign(s.goal - s.k) * Math.min(Math.abs(s.goal - s.k), dt * 1.5); }
      if (!s.root.visible) continue;
      // the emergency light: mostly dark, a red throb, a dying-tube flicker now and then
      s.flick -= dt; if (s.flick < -2 - h1(SEC_IDS.indexOf(s.id), Math.floor(t)) * 5) s.flick = 0.25;
      const fl = s.flick > 0 ? (Math.sin(t * 60) > 0 ? 0.2 : 0) : 0;
      const th = 0.5 + 0.5 * Math.sin(t * 2.2 + SEC_IDS.indexOf(s.id));
      // a near-black smoke, the faintest red throb (the screen's exposure lifts any hue in it a long way)
      s.sm.color.setRGB(0.004 + 0.006 * th * th, 0.0045, 0.007);
      s.sm.opacity = (0.9 - fl) * s.k;
      s.lm.color.setRGB(Math.sin(t * 5 + SEC_IDS.indexOf(s.id)) > 0 ? 0.95 : 0.18, 0.08, 0.04);
      s.smoke.visible = s.k > 0.01;
      if (s.id !== 'corridor') this.lightK.set(s.id as RoomId, (1 - 0.94 * s.k) + fl * 0.6);
      // a spark spits from the shut door now and then
      if (s.k > 0.5 && Math.random() < dt * 0.6) { const d = doorOf(s.id); const p = d.p.clone().addScaledVector(s.id === 'corridor' ? d.out.clone().negate() : d.out, 0.1).setY(0.4 + Math.random() * 1.6); for (let i = 0; i < 6; i++) this.spark(p, V((Math.random() - 0.5) * 1.5, Math.random() * 1.5, (Math.random() - 0.5) * 1.5), 0xffc060, 0.5); }
    }
    // alerts
    const live = new Set<number>();
    for (const a of this.ty.s.alerts) {
      if (a.k !== 'fire' && a.k !== 'breach' && a.k !== 'fault') continue;
      live.add(a.id);
      const f = this.fxFor(a.id, a.sec, a.k); f.t += dt;
      if (f.kind === 'fire') {
        f.light.intensity = 6 + Math.sin(t * 23) * 2 + Math.sin(t * 7.3) * 2;
        for (let i = 0; i < 3; i++) { const p = f.at.clone().add(V((Math.random() - 0.5) * 1.4, 0, (Math.random() - 0.5) * 1.2)); this.spark(p, V((Math.random() - 0.5) * 0.3, 0.9 + Math.random() * 0.8, (Math.random() - 0.5) * 0.3), Math.random() < 0.5 ? 0xff6010 : 0xffb030, 0.7); }
        if (Math.random() < 0.4) this.spark(f.at.clone().setY(1.2), V((Math.random() - 0.5) * 0.4, 0.7, (Math.random() - 0.5) * 0.4), 0x302824, 1.6);
        if (a.sec !== 'corridor') this.lightK.set(a.sec as RoomId, 0.55 + Math.random() * 0.3);
      } else if (f.kind === 'breach') {
        f.light.intensity = Math.sin(t * 6) > 0 ? 5 : 0.6;
        for (let i = 0; i < 3; i++) this.spark(f.at.clone(), f.n.clone().multiplyScalar(2.5 + Math.random() * 2).add(V((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8)), 0xb0c8d8, 0.5);
      } else {
        f.light.intensity = Math.sin(t * 9) > 0.3 ? 3 : 0;
        if (Math.random() < dt * 3) for (let i = 0; i < 10; i++) this.spark(f.at.clone(), V((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3), 0xffd060, 0.5);
      }
    }
    for (const [id, f] of this.fx) if (!live.has(id)) { f.light.removeFromParent(); f.light.dispose(); this.fx.delete(id); }
    // crew at work throw sparks where they work
    for (const j of this.ty.s.jobs) {
      if (!j.arrived || !j.crew || Math.random() > dt * 6) continue;
      const w = workSpot(j.sec), p = j.kind === 'repair' || j.kind === 'salvage' ? w.p.clone().addScaledVector(doorOf(j.sec).out, j.sec === 'corridor' ? 0.4 : -0.45).setY(0.9 + Math.random() * 0.8) : secCentre(j.sec).setY(1.2 + Math.random());
      for (let i = 0; i < 5; i++) this.spark(p, V((Math.random() - 0.5) * 2, Math.random() * 1.6, (Math.random() - 0.5) * 2), j.kind === 'salvage' ? 0xffa040 : 0xfff0b0, 0.4);
    }
    // the status lamps on level-3 trays blink
    for (const { g } of this.dress.values()) g.traverse((o) => { if (o.userData.blink !== undefined) o.visible = Math.sin(t * 3 + o.userData.blink * 1.7) > -0.3; if (o.userData.pop) { o.userData.pop = Math.max(0, o.userData.pop - dt * 2.5); const k = o.userData.pop; o.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.25 * k); } });
    // particles
    for (let i = 0; i < NP; i++) {
      const l = this.pl[i * 2]; if (l <= 0) { if (this.pp[i * 3 + 1] > -900) this.pp[i * 3 + 1] = -999; continue; }
      const nl = l - dt; this.pl[i * 2] = nl;
      const k = Math.max(0, nl / this.pl[i * 2 + 1]);
      this.pv[i * 3 + 1] -= dt * (this.pc[i * 3] > 0.5 && this.pc[i * 3 + 2] < 0.5 && this.pc[i * 3 + 1] > 0.6 ? 6 : 0.2);
      for (let a = 0; a < 3; a++) this.pp[i * 3 + a] += this.pv[i * 3 + a] * dt;
      if (k < 0.35) for (let a = 0; a < 3; a++) this.pc[i * 3 + a] *= 0.9;
      if (nl <= 0) this.pp[i * 3 + 1] = -999;
    }
    (this.pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.pts.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
  private applySealK(s: Seal) { s.sm.opacity = 0.9 * s.k; s.smoke.visible = s.k > 0.01; if (s.id !== 'corridor') this.lightK.set(s.id as RoomId, 1 - 0.94 * s.k); }
  dispose() { this.root.removeFromParent(); for (const f of this.fx.values()) f.light.dispose(); }
}

/** a soft round sprite for the particles */
let blobT: THREE.Texture | null = null;
function blob() {
  if (blobT) return blobT;
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  blobT = new THREE.CanvasTexture(c); return blobT;
}
void V3;
