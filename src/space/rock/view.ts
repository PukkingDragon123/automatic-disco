// The asteroid base in 3D (V9 section 3): the 64 x 64 tile grid of src/space/rock/sim.ts drawn top-down as an ONI-style
// cutaway. Every surface is a Blender model (tools/blender/models/space_*.py, public/models/v9/space): rock, ore, ice,
// carbon and crust tiles (craggy sides where a tunnel or space opens beside them, a top cap inside the mass, the crust
// stacked into cliffs over the void), dug floor and room decks, tunnel lamps, heaps, the lander, every machine and
// both drones; the crew are the shared human rigs (src/space/crew/model.ts). Tiles and heaps are instanced (a few draw
// calls), machines are clones with their moving parts (fans spin, wings track the sun, lamps show run state, the
// bulkhead leaf slides, the bay's arm works, drills turn, tubs tip). Sites under construction are holograms that fill
// as the work goes in. Overlays (ONI): O2 tints the tunnel floor by its air; power and water dim the rock and the
// HUD labels the machines (src/space/ui/hud.ts reads `labelTargets`).
//
// World units: a tile is 2 m; tile (x, y) spans world x in [2x, 2x + 2], z in [2y, 2y + 2]; the floor is y = 0 and
// the rock is cut at CREST (1.45 m) so the camera sees into the tunnels.
import * as THREE from 'three';
import { glbReady, glbInfo, cloneGlb, GlbInstances, preloadGlb } from '../../models/glb';
import { gbuf, GN_DECL } from '../../gfx/gbuf';
import { makeSpace } from '../../ui/globe';
import { buildCrewModel, type CrewModel } from '../crew/model';
import { N, K, TILE } from './grid';
import { BUILD, DRONES } from '../data/build';
import type { Base, Building, Crew, Drone } from './sim';
import type { CrewId } from '../crew/roster';
import { Fx } from './fx';
import { meridianSettings } from '../ui/settings';

export const CREST = 1.45;
const M = (n: string) => 'space/' + n;
const TILE_MODELS = ['rock_a', 'rock_b', 'rock_top', 'ore', 'ore_top', 'ice', 'ice_top', 'carbon', 'carbon_top', 'crust', 'floor_dug_a', 'floor_dug_b', 'floor_deck', 'lamp_post', 'pile_ore', 'pile_ice', 'pile_carbon'].map(M);
export const BASE_MODELS = [...TILE_MODELS, M('pod'), M('asteroid'), ...Object.values(BUILD).map((d) => d.model), ...Object.values(DRONES).map((d) => d.model)];
export type Overlay = 'none' | 'o2' | 'power' | 'water';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _y = new THREE.Vector3(0, 1, 0);
function mat(x: number, y: number, z: number, yaw: number, s = 1, sy = s) { _q.setFromAxisAngle(_y, yaw); _p.set(x, y, z); _s.set(s, sy, s); return _m.compose(_p, _q, _s); }
const hash = (x: number, y: number, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** world centre of a footprint */
export function fpCentre(b: { x: number; y: number; w: number; h: number }, out = new THREE.Vector3()) { return out.set((b.x + b.w / 2) * TILE, 0, (b.y + b.h / 2) * TILE); }

// ------------------------------------------------------------------ the construction hologram
const HOLO_V = `varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const HOLO_F = `uniform float uFill, uH, uT, uK; uniform vec3 uCol; varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){
  float h = vP.y / max(0.01, uH);
  float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float scan = step(0.5, fract(vP.y * 9.0 - uT * 1.5));
  float below = step(h, uFill);
  float edge = smoothstep(0.035, 0.0, abs(h - uFill));
  float a = (0.10 + rim * 0.45) * (below > 0.5 ? 1.0 : 0.35) * (0.75 + 0.25 * scan) + edge * 0.9;
  a = floor(a * 6.0) / 6.0 * uK;
  gl_FragColor = vec4(uCol * a, 0.0);
  gNormal = vec4(0.0);
}`;
function holoMat(col: number) {
  const m = new THREE.ShaderMaterial({
    vertexShader: HOLO_V, fragmentShader: GN_DECL + HOLO_F, transparent: true, depthWrite: false,
    uniforms: { uFill: { value: 0 }, uH: { value: 2 }, uT: { value: 0 }, uK: { value: 1 }, uCol: { value: new THREE.Color(col) } },
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  (m as unknown as { __gb: boolean }).__gb = true;
  return m;
}

// ------------------------------------------------------------------ painted decals (Px-style pixel textures)
function canvasTex(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; paint(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** a dig mark: an orange survey frame with corner ticks and hatched stripes, a pick glyph in the middle */
function markTex() {
  return canvasTex(32, 32, (c) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const edge = x < 2 || y < 2 || x > 29 || y > 29, tick = (x < 7 || x > 24) && (y < 7 || y > 24) && (x < 3 || y < 3 || x > 28 || y > 28);
      const stripe = ((x + y) >> 2) % 2 === 0;
      if (tick) { c.fillStyle = '#ffe2a0'; c.fillRect(x, y, 1, 1); }
      else if (edge) { c.fillStyle = '#de8f4e'; c.fillRect(x, y, 1, 1); }
      else if (stripe && (x < 6 || y < 6 || x > 25 || y > 25)) { c.fillStyle = 'rgba(222,143,78,0.55)'; c.fillRect(x, y, 1, 1); }
    }
    // a pick glyph
    const px = ['...........', '..XXXXXXX..', '.X...X...X.', '.....X.....', '.....X.....', '.....X.....', '.....X.....', '.....X.....'];
    px.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === 'X') { c.fillStyle = '#08090c'; c.fillRect(10 + i, 12 + j, 1, 1); c.fillStyle = '#ffe2a0'; c.fillRect(10 + i, 11 + j, 1, 1); } }));
  });
}
/** the tile cursor / selection brackets */
function bracketTex(col: string) {
  return canvasTex(32, 32, (c) => {
    c.fillStyle = '#08090c';
    for (const [x, y, w, h] of [[0, 0, 9, 3], [0, 0, 3, 9], [23, 0, 9, 3], [29, 0, 3, 9], [0, 29, 9, 3], [0, 23, 3, 9], [23, 29, 9, 3], [29, 23, 3, 9]]) c.fillRect(x, y, w, h);
    c.fillStyle = col;
    for (const [x, y, w, h] of [[1, 1, 7, 1], [1, 1, 1, 7], [24, 1, 7, 1], [30, 1, 1, 7], [1, 30, 7, 1], [1, 24, 1, 7], [24, 30, 7, 1], [30, 24, 1, 7]]) c.fillRect(x, y, w, h);
  });
}

interface BView { b: Building; root: THREE.Group; model: THREE.Group | null; done: boolean; holo: THREE.ShaderMaterial; orig: Map<THREE.Mesh, THREE.Material | THREE.Material[]>; nodes: Record<string, THREE.Object3D | undefined>; lamp: THREE.MeshBasicMaterial[]; h: number; bounce: number; spin: number }
interface CView { c: Crew; m: CrewModel; x: number; z: number; yaw: number; carry: THREE.Object3D | null; carryMat: string; dead: boolean; deadT: number; actT: number; lastAct: string; tag: string }
interface DView { d: Drone; root: THREE.Group; x: number; z: number; yaw: number; nodes: Record<string, THREE.Object3D | undefined>; spin: number; tub: number; load: THREE.Object3D | null }

export class BaseView {
  readonly scene = new THREE.Scene();
  readonly root = new THREE.Group();
  readonly fx: Fx;
  ready = false;
  overlay: Overlay = 'none';
  /** the tile under the pointer (-1 none), the selected building / crew (outlined by brackets) */
  hover = -1;
  selected: { kind: 'b' | 'c' | 'd' | 't'; id: number | string } | null = null;
  private sets = new Map<string, GlbInstances>();
  private tileKey = '';
  private bviews = new Map<number, BView>();
  private cviews = new Map<CrewId, CView>();
  private dviews = new Map<number, DView>();
  private marks: THREE.InstancedMesh;
  private markMat: THREE.MeshBasicMaterial;
  private cursor: THREE.Mesh; private selBox: THREE.Mesh;
  private ghost: { id: string; root: THREE.Group; mat: THREE.ShaderMaterial; foot: THREE.Mesh } | null = null;
  private rect: THREE.Mesh;
  private ovTex: THREE.DataTexture; private ovPlane: THREE.Mesh; private ovT = 0;
  private lamps: THREE.Vector3[] = [];
  private plights: THREE.PointLight[] = [];
  private hemi: THREE.HemisphereLight; readonly key: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private space: { group: THREE.Group; sun: THREE.Vector3 };
  private t = 0;

  constructor(readonly base: Base, readonly o: { crew?: boolean; quality?: 'low' | 'high' } = {}) {
    const s = this.scene;
    s.background = new THREE.Color(0x020308);
    s.add(this.root);
    this.space = makeSpace({ stars: 2400, radius: 700, sun: new THREE.Vector3(0.5, 0.7, -0.4).normalize(), dust: 90, dustR: [60, 300], nebula: true, seed: base.seed % 1000 }) as { group: THREE.Group; sun: THREE.Vector3 };
    this.space.group.position.set(64, -20, 64);
    s.add(this.space.group);
    this.hemi = new THREE.HemisphereLight(0x9aa8bc, 0x3a3028, 0.85); s.add(this.hemi);
    this.key = new THREE.DirectionalLight(0xfff0d8, 1.25); this.key.castShadow = true;
    this.key.shadow.mapSize.set(o.quality === 'low' ? 1024 : 2048, o.quality === 'low' ? 1024 : 2048); this.key.shadow.bias = -0.0005; this.key.shadow.normalBias = 0.04;
    const sc = this.key.shadow.camera as THREE.OrthographicCamera; sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 140;
    s.add(this.key, this.key.target);
    this.fill = new THREE.DirectionalLight(0x8aa8d8, 0.35); this.fill.position.set(-40, 30, 60); s.add(this.fill);
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffd9a0, 0, 11, 1.6); this.plights.push(l); s.add(l); }
    this.fx = new Fx((x, z) => this.floorAt(x, z));
    s.add(this.fx.group);
    // dig marks
    this.markMat = gbuf(new THREE.MeshBasicMaterial({ map: markTex(), transparent: true, depthWrite: false, color: 0xffffff }), 0);
    const pg = new THREE.PlaneGeometry(TILE * 0.96, TILE * 0.96).rotateX(-Math.PI / 2);
    this.marks = new THREE.InstancedMesh(pg, this.markMat, N * N); this.marks.count = 0; this.marks.frustumCulled = false; this.marks.renderOrder = 4;
    this.root.add(this.marks);
    // cursor, selection, drag rectangle
    const cm = gbuf(new THREE.MeshBasicMaterial({ map: bracketTex('#ffe2a0'), transparent: true, depthWrite: false, depthTest: false }), 0);
    this.cursor = new THREE.Mesh(new THREE.PlaneGeometry(TILE, TILE).rotateX(-Math.PI / 2), cm); this.cursor.renderOrder = 9; this.cursor.visible = false; this.root.add(this.cursor);
    const sm = gbuf(new THREE.MeshBasicMaterial({ map: bracketTex('#62a88f'), transparent: true, depthWrite: false, depthTest: false }), 0);
    this.selBox = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sm); this.selBox.renderOrder = 9; this.selBox.visible = false; this.root.add(this.selBox);
    const rm = gbuf(new THREE.MeshBasicMaterial({ color: 0xde8f4e, transparent: true, opacity: 0.28, depthWrite: false, depthTest: false }), 0);
    this.rect = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), rm); this.rect.renderOrder = 8; this.rect.visible = false; this.root.add(this.rect);
    // the overlay: one texel per tile over the whole rock at floor height
    this.ovTex = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N, THREE.RGBAFormat); this.ovTex.magFilter = THREE.LinearFilter; this.ovTex.minFilter = THREE.LinearFilter; this.ovTex.colorSpace = THREE.SRGBColorSpace;
    const om = gbuf(new THREE.MeshBasicMaterial({ map: this.ovTex, transparent: true, depthWrite: false }), 0);
    this.ovPlane = new THREE.Mesh(new THREE.PlaneGeometry(N * TILE, N * TILE).rotateX(-Math.PI / 2), om);
    this.ovPlane.position.set(N, 0.14, N); this.ovPlane.renderOrder = 3; this.ovPlane.visible = false;
    // DataTexture rows run bottom-up in v; the plane's v runs -z..: flip so row y = tile y
    this.ovTex.flipY = false;
    const uv = this.ovPlane.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    this.root.add(this.ovPlane);
  }

  async load() {
    await preloadGlb(BASE_MODELS);
    for (const n of TILE_MODELS) { const a = glbReady(n); if (a) this.sets.set(n, new GlbInstances(a, this.root, 64)); }
    // the rock's belly: the asteroid model squashed under the dug disc (its top hides below the crust cliffs), so a
    // low orbit (the title, the crew pick) sees a lumpy, cratered body under the base and not a flat plate
    const belly = cloneGlb(M('asteroid'));
    if (belly) {
      const bb = new THREE.Box3().setFromObject(belly), sz = bb.getSize(new THREE.Vector3()), W = N * TILE;
      belly.scale.set((W * 0.92) / sz.x, (W * 0.62) / sz.y, (W * 0.92) / sz.z);
      belly.position.set(W / 2 - ((bb.min.x + bb.max.x) / 2) * belly.scale.x, -5 - bb.max.y * belly.scale.y, W / 2 - ((bb.min.z + bb.max.z) / 2) * belly.scale.z);
      this.root.add(belly);
    }
    this.ready = true;
    this.sync(0);
  }
  /** floor height at a world point (particles bounce on it) */
  floorAt(x: number, z: number) {
    const tx = Math.floor(x / TILE), ty = Math.floor(z / TILE), g = this.base.grid;
    if (!g.inb(tx, ty)) return -40;
    const k = g.kind[g.idx(tx, ty)];
    return k === K.FLOOR ? 0.03 : k === K.VOID ? -40 : CREST;
  }

  // ------------------------------------------------------------------ tiles (rebuilt when the grid changes)
  private rebuildTiles() {
    const b = this.base, g = b.grid;
    const lists = new Map<string, THREE.Matrix4[]>();
    const put = (n: string, m: THREE.Matrix4) => { let l = lists.get(n); if (!l) lists.set(n, (l = [])); l.push(m.clone()); };
    const deck = new Set<number>();
    for (const r of b.rooms) {
      const frac = r.done ? 1 : r.prog / (r.w * r.h * 1.2); let k = 0;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++, k++) if (k < Math.floor(frac * r.w * r.h + 0.001)) deck.add(y * N + x);
    }
    this.lamps.length = 0;
    const lampAt: number[] = [];
    for (let i = 0; i < N * N; i++) {
      const k = g.kind[i]; if (k === K.VOID) continue;
      const x = i % N, y = (i / N) | 0, px = x * TILE + 1, pz = y * TILE + 1, v = g.vari[i], yaw = (v & 3) * Math.PI / 2;
      if (k === K.FLOOR) {
        if (deck.has(i)) put(M('floor_deck'), mat(px, 0, pz, 0));
        else put(M(v & 16 ? 'floor_dug_b' : 'floor_dug_a'), mat(px, 0, pz, yaw));
        // tunnel lamps: on a wall, spaced apart, never under a machine or a heap
        const walls = g.nb4(i).filter((j) => g.kind[j] !== K.FLOOR && g.kind[j] !== K.VOID);
        if (walls.length && g.occ[i] < 0 && !b.piles.has(i) && g.room[i] < 0 && hash(x, y, 3) < 0.3 && !lampAt.some((j) => Math.abs((j % N) - x) + Math.abs(((j / N) | 0) - y) < 4)) {
          const w = walls[0], wx = (w % N) - x, wy = ((w / N) | 0) - y;
          put(M('lamp_post'), mat(px + wx * 0.72, 0, pz + wy * 0.72, Math.atan2(-wx, -wy)));
          lampAt.push(i); this.lamps.push(new THREE.Vector3(px - wx * 0.1, 1.9, pz - wy * 0.1));
        }
        continue;
      }
      const ex = g.exposed(i);
      const name = k === K.ROCK ? (ex ? (v & 4 ? 'rock_b' : 'rock_a') : 'rock_top') : k === K.ORE ? (ex ? 'ore' : 'ore_top') : k === K.ICE ? (ex ? 'ice' : 'ice_top') : k === K.CARBON ? (ex ? 'carbon' : 'carbon_top') : 'crust';
      put(M(name), mat(px, 0, pz, yaw));
      if (k === K.CRUST) {
        // cliffs into space where the crust meets the void
        let edge = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (g.k(x + dx, y + dy) === K.VOID) edge = true;
        if (edge) { put(M('crust'), mat(px, -2, pz, yaw + Math.PI / 2)); put(M('crust'), mat(px, -4, pz, yaw + Math.PI, 0.94)); if (v & 8) put(M('crust'), mat(px, -6, pz, yaw, 0.82)); }
      }
    }
    // heaps
    for (const [i, p] of b.piles) {
      const x = i % N, y = (i / N) | 0, n = p.n <= 9 ? 1 : p.n <= 24 ? 2 : 3;
      for (let k = 0; k < n; k++) {
        const a = hash(x, y, k) * Math.PI * 2, r = k ? 0.45 : 0, s = 1.25 + Math.min(1, p.n / 40) * 0.6 - k * 0.15;
        put(M('pile_' + p.mat), mat(x * TILE + 1 + Math.cos(a) * r, 0.02, y * TILE + 1 + Math.sin(a) * r, a * 2, s));
      }
    }
    for (const [n, set] of this.sets) {
      const l = lists.get(n) ?? [];
      set.ensure(l.length);
      l.forEach((m, i) => set.set(i, m));
      set.commit(l.length);
    }
    // marks
    let mi = 0;
    for (let i = 0; i < N * N; i++) if (g.mark[i]) { const x = i % N, y = (i / N) | 0; this.marks.setMatrixAt(mi++, mat(x * TILE + 1, CREST + 0.62, y * TILE + 1, 0)); }
    this.marks.count = mi; this.marks.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ buildings
  private addB(b: Building) {
    const root = new THREE.Group();
    const name = b.def === 'pod' ? M('pod') : BUILD[b.def].model;
    const model = cloneGlb(name);
    const bv: BView = { b, root, model, done: b.done, holo: holoMat(0x62e8d8), orig: new Map(), nodes: {}, lamp: [], h: glbInfo(name)?.max[1] ?? 2, bounce: 0, spin: 0 };
    bv.holo.uniforms.uH.value = bv.h;
    if (model) {
      root.add(model);
      model.traverse((o) => {
        const me = o as THREE.Mesh;
        if (['fan', 'wing', 'lamp', 'leaf', 'arm', 'fore', 'door'].includes(o.name)) bv.nodes[o.name] = o;
        if (me.isMesh) bv.orig.set(me, me.material);
      });
      // the status lamp gets its own material (it shows this machine's run state)
      bv.nodes.lamp?.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && (me.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) { const c = (me.material as THREE.MeshBasicMaterial).clone(); me.material = c; bv.orig.set(me, c); bv.lamp.push(c); } });
    }
    this.placeB(bv);
    this.root.add(root);
    this.bviews.set(b.id, bv);
    this.skin(bv);
    return bv;
  }
  private placeB(bv: BView) {
    const b = bv.b, c = fpCentre(b);
    let y = 0;
    if (b.def === 'solar') y = CREST + 0.05;
    let yaw = b.def === 'pod' ? 0 : -b.rot * Math.PI / 2;
    if (b.def === 'door') {
      // the leaf spans the tunnel: across x when the rock is east and west of it
      const g = this.base.grid, solid = (x: number, yy: number) => { const k = g.k(x, yy); return k !== K.FLOOR; };
      yaw = solid(b.x - 1, b.y) || solid(b.x + 1, b.y) ? 0 : Math.PI / 2;
    }
    bv.root.position.set(c.x, y, c.z); bv.root.rotation.y = yaw;
  }
  /** site (hologram) or finished (its own materials) */
  private skin(bv: BView) {
    for (const [me, m] of bv.orig) { me.material = bv.done ? m : bv.holo; me.castShadow = bv.done; }
  }

  // ------------------------------------------------------------------ per frame
  sync(dt: number) {
    if (!this.ready) return;
    this.t += dt;
    const b = this.base;
    const key = b.grid.version + '|' + b.rooms.map((r) => `${r.id}:${r.done ? 'd' : Math.floor(r.prog / 1.2)}`).join(',') + '|' + b.piles.size;
    if (key !== this.tileKey) { this.tileKey = key; this.rebuildTiles(); }
    // marks pulse
    this.markMat.opacity = 0.75 + 0.25 * Math.sin(this.t * 4);
    // light: the star's angle follows the base clock; night is cool and dim (the lamps carry it)
    const sun = b.sun(), ang = (b.t / 150) * Math.PI * 2 + 0.6;
    this.key.intensity = 0.55 + sun * 0.85; this.key.color.setHSL(0.09, 0.45 * sun + 0.1, 0.78 + 0.1 * sun);
    this.hemi.intensity = 0.6 + sun * 0.3;
    // buildings
    const seen = new Set<number>();
    for (const q of b.buildings) {
      seen.add(q.id);
      let bv = this.bviews.get(q.id);
      if (!bv) bv = this.addB(q);
      bv.b = q;
      if (bv.done !== q.done) { bv.done = q.done; this.skin(bv); }
      this.animB(bv, dt, sun, ang);
    }
    for (const [id, bv] of this.bviews) if (!seen.has(id)) { bv.root.removeFromParent(); bv.holo.dispose(); this.bviews.delete(id); }
    // crew
    if (this.o.crew !== false) for (const c of b.crew) this.animC(c, dt);
    // drones
    const dseen = new Set<number>();
    for (const d of b.drones) { dseen.add(d.id); this.animD(d, dt); }
    for (const [id, dv] of this.dviews) if (!dseen.has(id)) { dv.root.removeFromParent(); this.dviews.delete(id); }
    // practical lights: the lamps nearest the camera's focus
    this.fx.update(dt, innerHeight);
    if (this.overlay !== 'none') { this.ovT -= dt; if (this.ovT <= 0) { this.ovT = 0.25; this.paintOverlay(); } }
    this.ovPlane.visible = this.overlay !== 'none';
  }
  /** aim the shadowed key and the lamp pool at the part of the rock the camera shows */
  focus(x: number, z: number) {
    const ang = (this.base.t / 150) * Math.PI * 2 + 0.6;
    this.key.position.set(x + Math.cos(ang) * 30, 60, z - 22 + Math.sin(ang) * 10); this.key.target.position.set(x, 0, z); this.key.target.updateMatrixWorld();
    const near = this.lamps.map((p) => ({ p, d: (p.x - x) ** 2 + (p.z - z) ** 2 })).sort((a, b) => a.d - b.d);
    this.plights.forEach((l, i) => { const n = near[i]; if (n && n.d < 40 * 40) { l.position.copy(n.p); l.intensity = 9; } else l.intensity = 0; });
  }
  private animB(bv: BView, dt: number, sun: number, ang: number) {
    const b = bv.b, n = bv.nodes;
    if (!b.done) {
      const work = b.def === 'pod' ? 1 : b.prog / BUILD[b.def].work;
      bv.holo.uniforms.uFill.value += (work - bv.holo.uniforms.uFill.value) * Math.min(1, dt * 6);
      bv.holo.uniforms.uT.value = this.t;
      bv.holo.uniforms.uK.value = this.overlay === 'none' ? 1 : 0.6;
    }
    const run = b.done ? b.run : 0;
    if (n.fan) { bv.spin += dt * run * 14; n.fan.rotation.y = bv.spin; }
    if (n.wing) n.wing.rotation.x = Math.sin(ang) * 0.5 * (b.done ? 1 : 0);
    if (n.arm) { const busy = b.order ? 1 : 0; bv.spin += dt * busy; n.arm.rotation.y = Math.sin(bv.spin * 1.3) * 0.7 * busy; if (n.fore) n.fore.rotation.x = Math.sin(bv.spin * 2.1) * 0.35 * busy; }
    if (n.leaf) {
      // the bulkhead opens for anyone close
      let near = false; for (const c of this.base.crew) if (c.alive && Math.abs(c.x - (b.x + 0.5)) < 1.2 && Math.abs(c.y - (b.y + 0.5)) < 1.2) near = true;
      for (const d of this.base.drones) if (Math.abs(d.x - (b.x + 0.5)) < 1.2 && Math.abs(d.y - (b.y + 0.5)) < 1.2) near = true;
      const goal = near && b.done ? 1.9 : 0; n.leaf.position.x += (goal - n.leaf.position.x) * Math.min(1, dt * 5);
    }
    if (bv.lamp.length) {
      const brown = this.base.flow.eff < 0.99 && b.def !== 'solar' && b.def !== 'rtg';
      const c = !b.done ? 0x203038 : brown && run > 0 ? (Math.sin(this.t * 8) > 0 ? 0xff5a3a : 0x401008) : run > 0.05 ? 0x5cff7a : b.def === 'pod' ? 0xffb02a : 0xffb02a;
      for (const m of bv.lamp) m.color.setHex(c).multiplyScalar(run > 0.05 || b.def === 'pod' ? 1.7 : 0.8);
    }
    if (bv.bounce > 0) {
      bv.bounce = Math.max(0, bv.bounce - dt);
      const k = bv.bounce / 0.55, s = 1 + Math.sin(k * Math.PI * 3) * 0.12 * k;
      bv.root.scale.set(2 - s, s, 2 - s);
    } else bv.root.scale.set(1, 1, 1);
  }
  /** a placement / completion bounce (squash and stretch) */
  bounceB(id: number) { const bv = this.bviews.get(id); if (bv) bv.bounce = 0.55; }
  buildingRoot(id: number) { return this.bviews.get(id)?.root ?? null; }

  private animC(c: Crew, dt: number) {
    let cv = this.cviews.get(c.id);
    if (!cv) {
      const m = buildCrewModel(c.id);
      m.root.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = true; } });
      this.root.add(m.root);
      cv = { c, m, x: c.x * TILE, z: c.y * TILE, yaw: c.facing, carry: null, carryMat: '', dead: false, deadT: 0, actT: 0, lastAct: '', tag: '' };
      this.cviews.set(c.id, cv);
    }
    cv.c = c;
    if (!c.alive) {
      if (!cv.dead) { cv.dead = true; cv.m.die(c.cause === 'SUFFOCATED' ? 'suffocate' : 'collapse', new THREE.Vector3(cv.x + 0.3, 1, cv.z + 0.3), 1.5); }
      // the GORE setting: ON leaves the fallen where they fell; REDUCED carries them off after a while; OFF at once
      const g = meridianSettings.gore, keep = g === 'off' ? 2.2 : g === 'reduced' ? 12 : Infinity;
      cv.deadT += dt;
      if (cv.m.root.visible && cv.deadT > keep) { cv.m.root.visible = false; this.fx.puff(cv.x, cv.z, 'rock'); }
      else if (!cv.m.root.visible && cv.deadT <= keep) cv.m.root.visible = true;
      if (cv.m.root.visible) cv.m.update(dt);
      return;
    }
    const t = c.task, b = this.base;
    let tx = c.x * TILE, tz = c.y * TILE, y = 0, yaw = c.facing, full = '';
    // asleep in a bunk / on a med bed: on the berth, along it
    const lying = (c.act === 'sleep' || c.act === 'heal') && t?.phase === 'work';
    if (lying && t) {
      const q = b.bld(t.b);
      if (q && (q.def === 'bunk' || q.def === 'med_bed')) {
        const ctr = fpCentre(q), ry = -q.rot * Math.PI / 2;
        tx = ctr.x + Math.sin(ry) * 0.85; tz = ctr.z + Math.cos(ry) * 0.85; y = q.def === 'bunk' ? (t.leg ? 1.12 : 0.36) : 0.62; yaw = ry;
      }
      full = 'lie';
    }
    const k = Math.min(1, dt * 10);
    const ox = cv.x, oz = cv.z;
    cv.x += (tx - cv.x) * k; cv.z += (tz - cv.z) * k;
    const sp = Math.hypot(cv.x - ox, cv.z - oz) / Math.max(1e-3, dt);
    let dy = yaw - cv.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); cv.yaw += dy * Math.min(1, dt * 9);
    cv.m.root.position.set(cv.x, y, cv.z); cv.m.root.rotation.y = cv.yaw;
    const ACT: Record<string, string> = { dig: 'dig', build: 'hammer', assemble: 'craft', tend: 'craft', research: 'type', eat: 'eat', pickup: 'pickup', drop: 'pickup', gasp: 'cough', carry: 'carry', heal: '', sleep: '' };
    const action = ACT[c.act] ?? '';
    if (action !== cv.lastAct) { cv.lastAct = action; cv.actT = 0; const prop = c.act === 'build' || c.act === 'assemble' ? 'wrench' : c.act === 'research' ? 'tablet' : c.act === 'eat' ? 'mug' : null; cv.m.showProp(prop && cv.m.props[prop] ? prop : null); }
    cv.actT += dt;
    cv.m.update(dt, { speed: lying ? 0 : Math.min(3, sp), full: full as never, action: action as never, actionT: cv.actT, actionDur: 1.2, tired: Math.max(0, 1 - c.energy / 60), panic: c.act === 'gasp' ? 0.8 : 0, fidget: c.act === 'idle' } as never);
    // a carried heap in the arms
    const carry = c.carry?.mat ?? '';
    if (carry !== cv.carryMat) {
      cv.carry?.removeFromParent(); cv.carry = null; cv.carryMat = carry;
      if (carry) { const p = cloneGlb(M('pile_' + carry)); if (p) { p.scale.setScalar(0.7); p.position.set(0, 0.95, 0.38); cv.m.root.add(p); cv.carry = p; } }
    }
    if (c.act === 'gasp' && Math.random() < dt * 3) this.fx.breath(cv.x + Math.sin(cv.yaw) * 0.3, 1.6, cv.z + Math.cos(cv.yaw) * 0.3);
  }
  private animD(d: Drone, dt: number) {
    let dv = this.dviews.get(d.id);
    if (!dv) {
      const root = new THREE.Group(), model = cloneGlb(DRONES[d.kind].model);
      dv = { d, root, x: d.x * TILE, z: d.y * TILE, yaw: d.facing, nodes: {}, spin: 0, tub: 0, load: null };
      if (model) { root.add(model); model.traverse((o) => { if (['boom', 'drill', 'tub'].includes(o.name)) dv!.nodes[o.name] = o; }); }
      root.scale.setScalar(1.15);
      this.root.add(root); this.dviews.set(d.id, dv);
      this.fx.finish(dv.x, dv.z, 0.8);
    }
    dv.d = d;
    const k = Math.min(1, dt * 8);
    dv.x += (d.x * TILE - dv.x) * k; dv.z += (d.y * TILE - dv.z) * k;
    let dy = d.facing - dv.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); dv.yaw += dy * Math.min(1, dt * 6);
    const bob = d.act === 'drive' ? Math.sin(this.t * 22) * 0.015 : 0;
    dv.root.position.set(dv.x, bob, dv.z); dv.root.rotation.y = dv.yaw;
    const n = dv.nodes;
    if (n.boom) n.boom.rotation.x += ((d.act === 'drill' ? 0.25 + Math.sin(this.t * 3) * 0.08 : -0.15) - n.boom.rotation.x) * Math.min(1, dt * 4);
    if (n.drill) { dv.spin += dt * (d.act === 'drill' ? 26 : 0); n.drill.rotation.z = dv.spin; }
    if (n.tub) { const g = d.act === 'dump' ? -0.9 : 0; dv.tub += (g - dv.tub) * Math.min(1, dt * 4); n.tub.rotation.x = dv.tub; }
    const carry = d.carry?.mat ?? '';
    if (n.tub && (carry ? !dv.load || dv.load.userData.mat !== carry : dv.load)) {
      dv.load?.removeFromParent(); dv.load = null;
      if (carry) { const p = cloneGlb(M('pile_' + carry)); if (p) { p.userData.mat = carry; p.scale.setScalar(0.85); p.position.set(0, 0.3, -0.62); n.tub.add(p); dv.load = p; } }
    }
  }
  crewWorld(id: CrewId, out = new THREE.Vector3()) { const v = this.cviews.get(id); return v ? out.set(v.x, 1.9, v.z) : null; }
  droneWorld(id: number, out = new THREE.Vector3()) { const v = this.dviews.get(id); return v ? out.set(v.x, 1.3, v.z) : null; }

  // ------------------------------------------------------------------ tools: cursor, ghost, drag rectangle, selection
  setCursor(i: number, col?: string) {
    this.hover = i;
    this.cursor.visible = i >= 0;
    if (i < 0) return;
    const x = i % N, y = (i / N) | 0, g = this.base.grid, k = g.kind[i];
    this.cursor.position.set(x * TILE + 1, k === K.FLOOR ? 0.12 : k === K.VOID ? 0 : CREST + 0.66, y * TILE + 1);
    (this.cursor.material as THREE.MeshBasicMaterial).color.set(col ?? '#ffffff');
  }
  setRect(r: { x0: number; y0: number; x1: number; y1: number; col: number; top: boolean } | null) {
    this.rect.visible = !!r; if (!r) return;
    const x = Math.min(r.x0, r.x1), y = Math.min(r.y0, r.y1), w = Math.abs(r.x1 - r.x0) + 1, h = Math.abs(r.y1 - r.y0) + 1;
    this.rect.position.set((x + w / 2) * TILE, r.top ? CREST + 0.7 : 0.16, (y + h / 2) * TILE); this.rect.scale.set(w * TILE, 1, h * TILE);
    (this.rect.material as THREE.MeshBasicMaterial).color.setHex(r.col);
  }
  /** the build ghost: the machine as a hologram on the footprint, teal where it fits and red where it does not */
  setGhost(id: string | null, x = 0, y = 0, w = 1, h = 1, rot = 0, ok = true, onCrust = false) {
    if (!id) { if (this.ghost) this.ghost.root.visible = false; return; }
    if (!this.ghost || this.ghost.id !== id) {
      if (this.ghost) { this.ghost.root.removeFromParent(); this.ghost.mat.dispose(); }
      const root = new THREE.Group(), mm = holoMat(0x62e8d8), model = cloneGlb(BUILD[id as keyof typeof BUILD].model);
      mm.uniforms.uFill.value = 1; mm.uniforms.uH.value = 2;
      if (model) { model.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.material = mm; me.castShadow = false; } }); root.add(model); }
      const fm = gbuf(new THREE.MeshBasicMaterial({ map: bracketTex('#62e8d8'), transparent: true, depthWrite: false, depthTest: false }), 0);
      const foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fm); foot.renderOrder = 9;
      this.root.add(root, foot);
      this.ghost = { id, root, mat: mm, foot };
    }
    const gh = this.ghost; gh.root.visible = true; gh.foot.visible = true;
    const c = fpCentre({ x, y, w, h }), yy = onCrust ? CREST + 0.05 : 0;
    gh.root.position.set(c.x, yy + 0.05 + Math.sin(this.t * 3) * 0.05, c.z); gh.root.rotation.y = -rot * Math.PI / 2;
    gh.foot.position.set(c.x, yy + 0.18, c.z); gh.foot.scale.set(w * TILE, 1, h * TILE);
    gh.mat.uniforms.uCol.value.setHex(ok ? 0x62e8d8 : 0xff5a3a); gh.mat.uniforms.uT.value = this.t;
    (gh.foot.material as THREE.MeshBasicMaterial).color.setHex(ok ? 0xffffff : 0xff8070);
  }
  hideGhost() { if (this.ghost) { this.ghost.root.visible = false; this.ghost.foot.visible = false; } }
  /** brackets round the selected thing */
  updateSel() {
    const s = this.selected, b = this.base;
    if (!s) { this.selBox.visible = false; return; }
    let x = 0, z = 0, w = TILE, h = TILE, y = 0.15;
    if (s.kind === 'b') { const q = b.bld(s.id as number); if (!q) { this.selected = null; this.selBox.visible = false; return; } const c = fpCentre(q); x = c.x; z = c.z; w = q.w * TILE + 0.4; h = q.h * TILE + 0.4; if (q.def === 'solar') y = CREST + 0.2; }
    else if (s.kind === 'c') { const v = this.cviews.get(s.id as CrewId); if (!v) return; x = v.x; z = v.z; w = h = 1.6; }
    else if (s.kind === 'd') { const v = this.dviews.get(s.id as number); if (!v) return; x = v.x; z = v.z; w = h = 1.8; }
    else { const i = s.id as number; x = (i % N) * TILE + 1; z = ((i / N) | 0) * TILE + 1; y = b.grid.kind[i] === K.FLOOR ? 0.15 : CREST + 0.68; }
    const k = 1 + Math.sin(this.t * 5) * 0.03;
    this.selBox.visible = true; this.selBox.position.set(x, y, z); this.selBox.scale.set(w * k, 1, h * k);
  }

  // ------------------------------------------------------------------ overlays
  private paintOverlay() {
    const g = this.base.grid, d = this.ovTex.image.data as Uint8Array;
    for (let i = 0; i < N * N; i++) {
      const o = i * 4;
      if (g.kind[i] !== K.FLOOR) { d[o + 3] = 0; continue; }
      if (this.overlay === 'o2') {
        // ONI's breathability: red (none) to amber to green to teal (rich)
        const a = Math.max(0, Math.min(1.4, g.o2[i]));
        const stops: [number, number, number, number][] = [[0, 200, 40, 30], [0.3, 230, 120, 40], [0.6, 220, 200, 70], [0.9, 90, 210, 110], [1.3, 70, 200, 220]];
        let c = stops[stops.length - 1];
        for (let s = 1; s < stops.length; s++) if (a <= stops[s][0]) { const p = stops[s - 1], q = stops[s], t = (a - p[0]) / (q[0] - p[0]); c = [a, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t]; break; }
        d[o] = c[1]; d[o + 1] = c[2]; d[o + 2] = c[3]; d[o + 3] = 150;
      } else {
        // power / water: the floor goes a dark slate so the machines' labels read
        d[o] = 24; d[o + 1] = 34; d[o + 2] = 48; d[o + 3] = 170;
      }
    }
    this.ovTex.needsUpdate = true;
  }

  // ------------------------------------------------------------------ fx from sim events
  tileWorld(i: number, out = new THREE.Vector3()) { return out.set((i % N) * TILE + 1, 0, ((i / N) | 0) * TILE + 1); }
  dispose() {
    this.fx.dispose();
    for (const s of this.sets.values()) s.dispose();
    for (const c of this.cviews.values()) c.m.dispose();
    for (const b of this.bviews.values()) b.holo.dispose();
    if (this.ghost) this.ghost.mat.dispose();
    this.marks.dispose(); this.markMat.map?.dispose(); this.markMat.dispose(); this.ovTex.dispose();
    this.space.group.traverse((o) => { const me = o as THREE.Mesh; me.geometry?.dispose(); (me.material as THREE.Material | undefined)?.dispose?.(); });
  }
}
