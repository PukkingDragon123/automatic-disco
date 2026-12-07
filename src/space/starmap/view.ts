// The star map in 3D (drawn from sector.ts; the sector never sees this): the sector laid out on a plane under the
// shared RTS camera, a faint survey grid, the lanes as dashed strips (the plotted route lit amber, a hovered route
// cream, lanes into pirate ground rust-red), and every node as its own models: the home rock, the three stations
// (their rings turning), the asteroid fields as slow-tumbling rocks, the boneyard's wrecks, the Red Thirteen's rock.
// A ring under each node in its owner's colour (blinking red under siege). The fleet, the merchants and the pirate
// patrols are their hulls' GLBs moving along the lanes (merchants docked circle their station).
import * as THREE from 'three';
import { cloneGlb, glbInfo } from '../../models/glb';
import { gbuf, F_EMIT } from '../../gfx/gbuf';
import { makeSpace } from '../../ui/globe';
import { CLASSES, FACTIONS, type ClassId } from '../fleet/data';
import { preloadFleet } from '../fleet/theme';
import type { Sector, SNode } from './sector';

export const MS = 0.1;
const OWN_COL: Record<string, string> = { player: '#62e8d8', pirate: '#ff5a3a', neutral: '#8e9190' };
function tex(c: HTMLCanvasElement) { const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; }
/** a node's ring: a dashed circle with tick marks and an inner dotted circle, 96 px */
function nodeRingTex(col: string) {
  const S = 96, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d')!;
  const dot = (px: number, py: number, k: string, s = 1) => { x.fillStyle = k; x.fillRect(px, py, s, s); };
  for (const pass of [0, 1]) {
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2; if (Math.floor(i / 5) % 2) continue;
      const px = Math.round(S / 2 + Math.cos(a) * 44), py = Math.round(S / 2 + Math.sin(a) * 44);
      if (pass === 0) dot(px - 1, py - 1, '#050607', 3); else dot(px, py, col);
    }
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2, px = Math.round(S / 2 + Math.cos(a) * 36), py = Math.round(S / 2 + Math.sin(a) * 36);
      if (pass === 0) dot(px - 1, py - 1, '#050607', 2); else dot(px, py, col);
    }
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      for (let j = 38; j < 47; j++) { const px = Math.round(S / 2 + Math.cos(a) * j), py = Math.round(S / 2 + Math.sin(a) * j); if (pass === 0) dot(px - 1, py - 1, '#050607', 3); else dot(px, py, col); }
    }
  }
  return tex(c);
}
function laneTex() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 4; const x = c.getContext('2d')!;
  x.fillStyle = '#050607'; x.fillRect(0, 0, 10, 4); x.fillStyle = '#ffffff'; x.fillRect(1, 1, 8, 2);
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; return t;
}
function gridTex() {
  const S = 128, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(98,232,216,0.16)'; x.fillRect(0, 0, S, 1); x.fillRect(0, 0, 1, S);
  x.fillStyle = 'rgba(98,232,216,0.07)'; for (let i = 32; i < S; i += 32) { x.fillRect(0, i, S, 1); x.fillRect(i, 0, 1, S); }
  x.fillStyle = 'rgba(232,226,200,0.25)'; for (const [a, b] of [[0, 0]]) { x.fillRect(a, b, 5, 1); x.fillRect(a, b, 1, 5); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

interface NodeVis { n: SNode; root: THREE.Group; ring: THREE.Mesh; ringCol: string; spin: THREE.Object3D[]; rocks: { o: THREE.Object3D; w: THREE.Vector3 }[] }
interface ShipMark { o: THREE.Group; glow: THREE.Mesh | null; seen: boolean; ang: number }

export class StarmapView {
  readonly scene = new THREE.Scene();
  ready = false;
  private nodes: NodeVis[] = [];
  private lanes: { a: number; b: number; m: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  private ringTex = new Map<string, THREE.Texture>();
  private selRing: THREE.Mesh; private hovRing: THREE.Mesh;
  private marks = new Map<string, ShipMark>();
  private glowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private glowMat: THREE.MeshBasicMaterial;
  private t = 0;
  sel = -1; hover = -1;
  route: number[] = []; preview: number[] = [];

  constructor(readonly s: Sector) {
    const sc = this.scene;
    sc.background = new THREE.Color(0x020308);
    const sun = new THREE.Vector3(-0.4, 0.75, -0.5).normalize();
    const sp = makeSpace({ stars: 2600, radius: 900, sun, dust: 60, dustR: [200, 600], nebula: true, seed: (s.seed % 997) + 3 }) as { group: THREE.Group };
    sp.group.position.set(63, 0, 34); sc.add(sp.group);
    sc.add(new THREE.HemisphereLight(0xa8b4c8, 0x2a2420, 0.9));
    const key = new THREE.DirectionalLight(0xfff0d8, 1.6); key.position.copy(sun).multiplyScalar(100).add(new THREE.Vector3(63, 0, 34)); key.target.position.set(63, 0, 34); sc.add(key, key.target);
    const fill = new THREE.DirectionalLight(0x8aa8d8, 0.4); fill.position.set(140, 40, 100); sc.add(fill);
    // the survey grid
    const g = gridTex(); g.repeat.set(16, 10);
    const gm = gbuf(new THREE.MeshBasicMaterial({ map: g, transparent: true, depthWrite: false }), 0);
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(160, 100).rotateX(-Math.PI / 2), gm); grid.position.set(63, -1.2, 34); grid.renderOrder = 1; sc.add(grid);
    const rm = (col: string) => gbuf(new THREE.MeshBasicMaterial({ map: this.ring(col), transparent: true, depthWrite: false }), 0);
    this.selRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), rm('#f2c862')); this.selRing.scale.setScalar(15); this.selRing.renderOrder = 3; sc.add(this.selRing);
    this.hovRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), rm('#e8e2c8')); this.hovRing.scale.setScalar(14); this.hovRing.renderOrder = 3; sc.add(this.hovRing);
    const gl = document.createElement('canvas'); gl.width = 16; gl.height = 16; const gx = gl.getContext('2d')!;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5) / 8; const a = Math.max(0, 1 - d) ** 2; gx.fillStyle = `rgba(150,210,255,${(Math.floor(a * 4) / 4).toFixed(2)})`; gx.fillRect(x, y, 1, 1); }
    this.glowMat = gbuf(new THREE.MeshBasicMaterial({ map: tex(gl), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1.8, 1.8, 2) }), F_EMIT);
  }
  private ring(col: string) { let t = this.ringTex.get(col); if (!t) { t = nodeRingTex(col); this.ringTex.set(col, t); } return t; }
  static wx(n: { x: number }) { return n.x * MS; }
  static wz(n: { z: number }) { return n.z * MS; }

  async load() {
    await preloadFleet();
    const sc = this.scene, s = this.s;
    let seed = s.seed >>> 0; const rnd = () => { seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return seed / 4294967296; };
    // lanes
    const lt = laneTex();
    for (const l of s.lanes) {
      const A = s.nodes[l.a], B = s.nodes[l.b], ax = A.x * MS, az = A.z * MS, bx = B.x * MS, bz = B.z * MS, len = Math.hypot(bx - ax, bz - az);
      const t = lt.clone(); t.repeat.set(len / 1.6, 1); t.needsUpdate = true;
      const mat = gbuf(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: 0x6a7a80 }), 0);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
      m.position.set((ax + bx) / 2, -0.6, (az + bz) / 2); m.rotation.y = Math.atan2(bx - ax, bz - az) + Math.PI / 2; m.scale.set(len, 1, 0.42); m.renderOrder = 2;
      sc.add(m); this.lanes.push({ a: l.a, b: l.b, m, mat });
    }
    // nodes
    for (const n of s.nodes) {
      const root = new THREE.Group(); root.position.set(n.x * MS, 0, n.z * MS); sc.add(root);
      const spin: THREE.Object3D[] = [], rocks: NodeVis['rocks'] = [];
      const put = (name: string, x: number, y: number, z: number, k: number, ry = 0, rx = 0) => { const g = cloneGlb(name); if (!g) return null; g.position.set(x, y, z); g.scale.setScalar(k); g.rotation.set(rx, ry, 0); root.add(g); return g; };
      const rockAt = (k: number, r: number, y: number) => { const a = rnd() * Math.PI * 2, rr = r * Math.sqrt(rnd()); const o = put('space/asteroid', Math.cos(a) * rr, y + (rnd() - 0.5) * 1.5, Math.sin(a) * rr, k * (0.5 + rnd()), rnd() * 6, rnd() * 3); if (o) rocks.push({ o, w: new THREE.Vector3((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3) }); };
      if (n.kind === 'home') { const a = put('space/asteroid', 0, -3, 0, 0.62, 0.4, 0.2); if (a) rocks.push({ o: a, w: new THREE.Vector3(0, 0.02, 0) }); for (let i = 0; i < 4; i++) rockAt(0.09, 5, -0.6); put('space/pod', 0.6, 3.2, 0.4, 0.42, 0.8); }
      else if (n.kind === 'station') { const g = put('space/station', 0, -1.2, 0, 0.13, rnd() * 6); const r = g?.getObjectByName('ring'); if (r) spin.push(r); }
      else if (n.kind === 'field') { const k = n.yield.ice && !n.yield.ore ? 0.16 : 0.2; for (let i = 0; i < 9; i++) rockAt(k, 4.2, -1); }
      else if (n.kind === 'derelict') {
        const w = put('space/ship_hauler', -0.5, -0.4, 0.5, 0.13, 2.2, 0.5);
        w?.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { const m = (me.material as THREE.MeshLambertMaterial).clone(); m.color = new THREE.Color(0.38, 0.34, 0.32); me.material = gbuf(m, 1); } });
        for (let i = 0; i < 5; i++) { const a = rnd() * 6.28; const o = put('space/debris', Math.cos(a) * 3.5, -0.4, Math.sin(a) * 3.5, 0.18 + rnd() * 0.12, rnd() * 6, rnd() * 2); if (o) rocks.push({ o, w: new THREE.Vector3((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.4, 0) }); }
      } else if (n.kind === 'pirate') { put('space/pirate_base', 0, -1.6, -0.8, 0.2, -0.6); for (let i = 0; i < 4; i++) rockAt(0.1, 5, -1); }
      const col = this.ringCol(n);
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), gbuf(new THREE.MeshBasicMaterial({ map: this.ring(col), transparent: true, depthWrite: false }), 0));
      ring.position.set(n.x * MS, -0.9, n.z * MS); ring.scale.setScalar(12); ring.renderOrder = 3; sc.add(ring);
      this.nodes.push({ n, root, ring, ringCol: col, spin, rocks });
    }
    this.ready = true;
  }
  private ringCol(n: SNode) { return n.kind === 'station' && n.faction ? FACTIONS[n.faction].col : OWN_COL[n.owner]; }

  /** a hull on the map (fleet, merchant, patrol): its GLB small, an engine glow at the stern */
  private mark(key: string, cls: ClassId, k: number): ShipMark {
    let m = this.marks.get(key);
    if (!m) {
      const o = new THREE.Group(); o.rotation.order = 'YXZ';
      const g = cloneGlb(CLASSES[cls].model); const info = glbInfo(CLASSES[cls].model);
      if (g) { g.scale.setScalar(k); g.position.y = -((info?.min[1] ?? 0) + (info?.max[1] ?? 4)) / 2 * k; o.add(g); }
      const glow = new THREE.Mesh(this.glowGeo, this.glowMat); glow.position.set(0, 0, (info?.min[2] ?? -8) * k - 0.4); glow.scale.setScalar(2.2); glow.renderOrder = 6; o.add(glow);
      this.scene.add(o);
      m = { o, glow, seen: true, ang: 0 };
      this.marks.set(key, m);
    }
    m.seen = true;
    return m;
  }
  /** a point along a lane, map units */
  private along(a: number, b: number, k: number) { const A = this.s.nodes[a], B = this.s.nodes[b]; return { x: (A.x + (B.x - A.x) * k) * MS, z: (A.z + (B.z - A.z) * k) * MS, h: Math.atan2(B.x - A.x, B.z - A.z) }; }
  fleetPos(out = new THREE.Vector3()) {
    const f = this.s.fleet;
    if (f.to >= 0) { const p = this.along(f.at, f.to, f.prog); return out.set(p.x, 0, p.z); }
    const n = this.s.nodes[f.at]; return out.set(n.x * MS + 5.2, 0, n.z * MS + 2.4);
  }

  sync(dt: number) {
    if (!this.ready) return;
    this.t += dt;
    const s = this.s;
    for (const v of this.nodes) {
      for (const r of v.spin) r.rotation.y += dt * 0.25;
      for (const r of v.rocks) { r.o.rotation.x += r.w.x * dt; r.o.rotation.y += r.w.y * dt; r.o.rotation.z += r.w.z * dt; }
      const col = this.ringCol(v.n);
      const rm = v.ring.material as THREE.MeshBasicMaterial;
      if (col !== v.ringCol) { v.ringCol = col; rm.map = this.ring(col); rm.needsUpdate = true; }
      rm.opacity = v.n.siege > 0 ? (Math.floor(this.t * 3) % 2 ? 1 : 0.25) : 0.85;
      v.ring.rotation.y = this.t * (v.n.owner === 'player' ? 0.15 : 0.05);
    }
    // lanes: the route amber, the preview cream, pirate ground rust
    const on = (p: number[], from: number) => { const set = new Set<string>(); let prev = from; for (const n of p) { set.add(prev < n ? `${prev}-${n}` : `${n}-${prev}`); prev = n; } return set; };
    const f = s.fleet, from = f.to >= 0 ? f.to : f.at;
    const route = on(this.route, from); if (f.to >= 0) route.add(f.at < f.to ? `${f.at}-${f.to}` : `${f.to}-${f.at}`);
    const prev = on(this.preview, from);
    for (const l of this.lanes) {
      const k = l.a < l.b ? `${l.a}-${l.b}` : `${l.b}-${l.a}`;
      const hostile = s.nodes[l.a].owner === 'pirate' || s.nodes[l.b].owner === 'pirate';
      const c = route.has(k) ? 0xf2c862 : prev.has(k) ? 0xfff4d0 : hostile ? 0x8a3a2a : 0x4a5a60;
      l.mat.color.setHex(c); l.mat.opacity = route.has(k) || prev.has(k) ? 1 : 0.8;
      l.m.scale.z = route.has(k) || prev.has(k) ? 0.62 : 0.42;
      if (route.has(k) && l.mat.map) l.mat.map.offset.x -= dt * 1.2;
    }
    // selection rings
    const sn = s.nodes[this.sel], hn = s.nodes[this.hover];
    this.selRing.visible = !!sn; if (sn) { this.selRing.position.set(sn.x * MS, -0.8, sn.z * MS); this.selRing.rotation.y = -this.t * 0.4; this.selRing.scale.setScalar(14.5 + Math.sin(this.t * 4) * 0.4); }
    this.hovRing.visible = !!hn && this.hover !== this.sel; if (hn) { this.hovRing.position.set(hn.x * MS, -0.85, hn.z * MS); this.hovRing.rotation.y = this.t * 0.3; }
    // the fleet: its hulls in a short line along its heading
    const fp = this.fleetPos();
    let fh = 0;
    if (f.to >= 0) fh = this.along(f.at, f.to, 0).h; else fh = 2.2 + Math.sin(this.t * 0.2) * 0.1;
    f.ships.forEach((sh, k) => {
      const m = this.mark('f:' + sh.id, sh.cls, 0.15);
      m.ang = fh;
      const back = k === 0 ? 0 : 2.6, side = k === 0 ? 0 : (k % 2 ? 1.8 : -1.8);
      m.o.position.set(fp.x - Math.sin(fh) * back + Math.cos(fh) * side, 0.4 + Math.sin(this.t * 1.3 + k) * 0.12, fp.z - Math.cos(fh) * back - Math.sin(fh) * side);
      m.o.rotation.set(0, fh, Math.sin(this.t * 0.9 + k) * 0.05);
      if (m.glow) { m.glow.visible = f.to >= 0; m.glow.scale.setScalar(2 + Math.random() * 0.4); }
    });
    // merchants
    for (const mc of s.merchants) {
      if (!mc.alive) continue;
      const m = this.mark('m:' + mc.id, mc.cls, 0.1);
      if (mc.to >= 0) { const p = this.along(mc.at, mc.to, mc.prog); m.o.position.set(p.x, 0.2, p.z); m.o.rotation.set(0, p.h, 0); if (m.glow) m.glow.visible = true; }
      else {
        const n = s.nodes[mc.at], a = this.t * 0.12 + mc.id * 1.7, R = 6.5 + (mc.id % 3) * 0.8;
        m.o.position.set(n.x * MS + Math.cos(a) * R, 0.2, n.z * MS + Math.sin(a) * R); m.o.rotation.set(0, -a, 0);
        if (m.glow) m.glow.visible = false;
      }
    }
    // pirate patrols
    for (const p of s.patrols) {
      p.ships.forEach((sh, k) => {
        const m = this.mark(`p:${p.id}:${sh.id}`, sh.cls, 0.13);
        let x: number, z: number, h: number;
        if (p.to >= 0) { const q = this.along(p.at, p.to, p.prog); x = q.x; z = q.z; h = q.h; } else { const n = s.nodes[p.at]; const a = this.t * 0.3 + k * 2.1; x = n.x * MS - 4 + Math.cos(a) * 2.5; z = n.z * MS - 3 + Math.sin(a) * 2.5; h = -a; }
        const back = k * 1.8;
        m.o.position.set(x - Math.sin(h) * back + (k % 2 ? 1 : -1) * Math.cos(h) * (k ? 1.2 : 0), 0.3, z - Math.cos(h) * back);
        m.o.rotation.set(0, h, 0);
        if (m.glow) m.glow.visible = p.to >= 0;
      });
    }
    for (const [k, m] of this.marks) { if (!m.seen) { m.o.removeFromParent(); this.marks.delete(k); } else m.seen = false; }
  }
  /** the node nearest a world point (within r) */
  nodeAt(x: number, z: number, r = 7) { let b = -1, bd = r; for (const n of this.s.nodes) { const d = Math.hypot(n.x * MS - x, n.z * MS - z); if (d < bd) { bd = d; b = n.id; } } return b; }
  /** where a merchant / patrol sits now (tags) */
  merchantPos(id: number, out: THREE.Vector3) { const m = this.marks.get('m:' + id); return m ? out.copy(m.o.position) : null; }
  patrolPos(id: number, out: THREE.Vector3) { for (const [k, m] of this.marks) if (k.startsWith(`p:${id}:`)) return out.copy(m.o.position); return null; }
  dispose() {
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).userData?.own) (m.material as THREE.Material).dispose(); });
    for (const l of this.lanes) { l.mat.map?.dispose(); l.mat.dispose(); }
    for (const t of this.ringTex.values()) t.dispose();
  }
}
