// The battle in 3D (drawn from sim.ts each frame; the sim never sees this). Every hull is its Blender GLB: turrets turn
// on their nodes, engines burn at their anchors (plumes that grow with thrust), the loose x_* parts tear away and
// drift as the hull is beaten down, the paint darkens and the wound smokes as the hull drops, hits flash. Shields are a
// shimmering bubble that lights up where it is struck. Wrecks burst into chunks of the debris model and cargo pods
// (their own models) that drift, spin and are reeled in by tractor beams. Shots are tracer streaks, missiles are the
// missile model with a motor trail; explosions are fire, sparks, smoke, a shock ring and a flash of light.
// The backdrop follows where the fight is: rocks for a field, the station, the pirates' rock, the boneyard's wrecks.
import * as THREE from 'three';
import { cloneGlb, glbInfo } from '../../models/glb';
import { gbuf, GN_DECL, F_EMIT } from '../../gfx/gbuf';
import { makeSpace } from '../../ui/globe';
import { CLASSES, WEAPONS, type GoodId } from '../fleet/data';
import { preloadFleet } from '../fleet/theme';
import { ARENA, type Battle, type BEvent, type BShip, type Debris } from './sim';
import { BattleFx } from './fx';

export type Backdrop = 'field' | 'station' | 'pirate' | 'derelict' | 'home' | 'deep';
const SHOT_Y = 0.6;

// ------------------------------------------------------------------ shield bubble
const SH_V = `varying vec3 vN; varying vec3 vV; varying vec3 vL;
void main(){ vL = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const SH_F = `uniform vec3 uCol; uniform float uA; uniform float uFlash; uniform vec3 uHit; uniform float uT; uniform float uDown;
varying vec3 vN; varying vec3 vV; varying vec3 vL;
void main(){
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(f, 2.6);
  // a hex-ish lattice that crawls slowly over the bubble
  vec2 p = vec2(atan(vL.z, vL.x) * 6.0, vL.y * 7.0 + uT * 0.4);
  vec2 g = abs(fract(p + vec2(0.5 * floor(p.y), 0.0)) - 0.5);
  float cell = smoothstep(0.42, 0.5, max(g.x, g.y));
  float hit = exp(-pow(distance(vL, uHit) * 2.6, 2.0)) * uFlash;
  float flick = 0.85 + 0.15 * sin(uT * 23.0 + vL.y * 30.0);
  float a = (rim * (0.35 + cell * 0.65) * uA * flick + hit * (0.7 + cell) + rim * uFlash * 0.35) ;
  a += uDown * rim * 0.8 * step(0.5, fract(uT * 9.0));
  a = floor(a * 6.0 + 0.5) / 6.0;
  gl_FragColor = vec4(uCol * a, 0.0);
  gNormal = vec4(0.0);
}`;
function shieldMat() {
  const m = new THREE.ShaderMaterial({
    vertexShader: SH_V, fragmentShader: GN_DECL + SH_F,
    uniforms: { uCol: { value: new THREE.Color(0x62e8d8).multiplyScalar(1.6) }, uA: { value: 0.3 }, uFlash: { value: 0 }, uHit: { value: new THREE.Vector3(0, 0, 1) }, uT: { value: 0 }, uDown: { value: 0 } },
    transparent: true, depthWrite: false,
  });
  Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  (m as unknown as { __gb: boolean }).__gb = true;
  return m;
}

// ------------------------------------------------------------------ textures drawn in code (pixel art)
function plumeTex() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 32;
  const x = c.getContext('2d')!;
  for (let y = 0; y < 32; y++) { const k = y / 31; const a = Math.pow(k, 1.6); x.fillStyle = `rgba(${Math.round(120 + 135 * a)},${Math.round(170 + 85 * a)},255,${a.toFixed(3)})`; x.fillRect(0, y, 4, 1); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** a selection bracket ring: dashed circle with four ticks, 64 x 64 */
function ringTex(col: string, ticks = true) {
  const S = 64, c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2; if (Math.floor(i / 4) % 2 && !ticks) continue;
    const r = 29, px = Math.round(S / 2 + Math.cos(a) * r), py = Math.round(S / 2 + Math.sin(a) * r);
    x.fillStyle = '#050607'; x.fillRect(px - 1, py - 1, 3, 3);
  }
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2; if (Math.floor(i / 4) % 2 && !ticks) continue;
    const r = 29, px = Math.round(S / 2 + Math.cos(a) * r), py = Math.round(S / 2 + Math.sin(a) * r);
    x.fillStyle = col; x.fillRect(px, py, 1, 1);
  }
  if (ticks) for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2;
    for (let j = 22; j < 32; j++) { const px = Math.round(S / 2 + Math.cos(a) * j), py = Math.round(S / 2 + Math.sin(a) * j); x.fillStyle = '#050607'; x.fillRect(px - 1, py - 1, 3, 3); x.fillStyle = col; x.fillRect(px, py, 1, 1); }
  }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}

interface ShipVis {
  s: BShip; root: THREE.Group; model: THREE.Group; cy: number;
  turrets: { o: THREE.Object3D; base: number }[];
  mats: THREE.MeshLambertMaterial[];
  shield: THREE.Mesh; su: Record<string, { value: unknown }>;
  plumes: { m: THREE.Mesh; k: number }[];
  ring: THREE.Mesh; bank: number; gone: boolean; warp: number; burnT: number;
}
interface DebVis { d: Debris; o: THREE.Object3D; spin: number; sink: number }
interface MslVis { o: THREE.Object3D; seen: boolean }

export class BattleView {
  readonly scene = new THREE.Scene();
  readonly fx = new BattleFx();
  ready = false;
  private vis: ShipVis[] = [];
  private deb = new Map<number, DebVis>();
  private msl = new Map<number, MslVis>();
  private shots: THREE.InstancedMesh;
  private beams: THREE.LineSegments;
  private marker: THREE.Group;
  private markerT = 9;
  private goals: THREE.LineSegments;
  private lights: { l: THREE.PointLight; t: number; k: number }[] = [];
  private plumeMat: THREE.MeshBasicMaterial;
  private plumeGeo: THREE.ConeGeometry;
  private ringTex = { me: ringTex('#62e8d8'), sel: ringTex('#c8fff4'), foe: ringTex('#ff6a4a', false), tgt: ringTex('#ff5a3a'), hov: ringTex('#f2c862') };
  private chunkTpl: THREE.Object3D[] = [];
  private t = 0;
  sel = new Set<number>();
  hover = -1;
  targeted = new Set<number>();

  constructor(readonly b: Battle, readonly where: Backdrop = 'deep', seed = 1) {
    const s = this.scene;
    s.background = new THREE.Color(0x020308);
    const sun = new THREE.Vector3(-0.55, 0.62, -0.56).normalize();
    const sp = makeSpace({ stars: 2600, radius: 1700, sun, dust: 140, dustR: [380, 1100], nebula: true, seed: seed % 1000 }) as { group: THREE.Group };
    s.add(sp.group);
    s.add(new THREE.HemisphereLight(0x9aa8bc, 0x2a2420, 0.75));
    const key = new THREE.DirectionalLight(0xfff0d8, 1.7); key.position.copy(sun).multiplyScalar(400); s.add(key, key.target);
    const fill = new THREE.DirectionalLight(0x8aa8d8, 0.4); fill.position.set(300, 120, 260); s.add(fill);
    const rim = new THREE.DirectionalLight(0xffc890, 0.35); rim.position.set(80, -60, 400); s.add(rim);
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffb060, 0, 160, 1.2); this.lights.push({ l, t: 0, k: 0 }); s.add(l); }
    s.add(this.fx.group);
    // tracers: one instanced streak for every live shell
    const sm = gbuf(new THREE.MeshBasicMaterial({ color: 0xffffff }), F_EMIT);
    this.shots = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sm, 1200); this.shots.count = 0; this.shots.frustumCulled = false; this.shots.renderOrder = 5;
    this.shots.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(1200 * 3), 3);
    s.add(this.shots);
    const bm = gbuf(new THREE.LineBasicMaterial({ color: new THREE.Color(0x62e8d8).multiplyScalar(1.4), transparent: true, opacity: 0.8 }), 0);
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6), 3).setUsage(THREE.DynamicDrawUsage)); bg.setDrawRange(0, 0);
    this.beams = new THREE.LineSegments(bg, bm); this.beams.frustumCulled = false; this.beams.renderOrder = 6; s.add(this.beams);
    const gm = gbuf(new THREE.LineDashedMaterial({ color: 0x62e8d8, dashSize: 6, gapSize: 5, transparent: true, opacity: 0.7 }), 0);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 6), 3).setUsage(THREE.DynamicDrawUsage)); gg.setDrawRange(0, 0);
    this.goals = new THREE.LineSegments(gg, gm); this.goals.frustumCulled = false; s.add(this.goals);
    // the move marker: a ring that snaps in and fades
    this.marker = new THREE.Group();
    const mm = gbuf(new THREE.MeshBasicMaterial({ map: ringTex('#62e8d8'), transparent: true, depthWrite: false }), 0);
    const mk = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mm); mk.scale.setScalar(26); this.marker.add(mk);
    this.marker.visible = false; s.add(this.marker);
    this.plumeMat = gbuf(new THREE.MeshBasicMaterial({ map: plumeTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1.6, 1.6, 1.8) }), F_EMIT);
    this.plumeGeo = new THREE.ConeGeometry(0.5, 1, 10, 1, true); this.plumeGeo.rotateX(-Math.PI / 2); this.plumeGeo.translate(0, 0, -0.5);
    // flip the cone's v so the bright end sits at the nozzle
    const uv = this.plumeGeo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  }

  async load() {
    await preloadFleet();
    this.backdrop();
    // debris chunk templates: the model's body and its five loose plates
    for (let k = 0; k < 6; k++) {
      const g = cloneGlb('space/debris'); if (!g) continue;
      if (k === 0) { for (let j = 1; j <= 5; j++) g.getObjectByName('d' + j)?.removeFromParent(); this.chunkTpl.push(g); }
      else { const o = g.getObjectByName('d' + k); if (o) { o.removeFromParent(); o.position.set(0, 0, 0); const h = new THREE.Group(); h.add(o); this.chunkTpl.push(h); } }
    }
    for (const s of this.b.ships) this.vis.push(this.makeShip(s));
    this.ready = true;
  }

  private makeShip(s: BShip): ShipVis {
    const d = CLASSES[s.cls], info = glbInfo(d.model);
    const root = new THREE.Group(); root.rotation.order = 'YXZ';
    const model = cloneGlb(d.model) ?? new THREE.Group();
    const cy = info ? (info.min[1] + info.max[1]) / 2 : 2;
    model.position.y = -cy;
    root.add(model);
    // per-ship materials: the paint darkens and flashes with this hull's damage
    const mats: THREE.MeshLambertMaterial[] = [], done = new Map<THREE.Material, THREE.Material>();
    model.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      const m = me.material as THREE.Material;
      if (!(m as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.MeshLambertMaterial).transparent) return;
      let c = done.get(m);
      if (!c) { c = gbuf((m as THREE.MeshLambertMaterial).clone(), 1); c.userData = { ...m.userData }; done.set(m, c); mats.push(c as THREE.MeshLambertMaterial); }
      me.material = c;
    });
    const turrets = d.guns.map((g) => { const o = model.getObjectByName(g.node) ?? new THREE.Object3D(); return { o, base: o.rotation.y }; });
    // the shield: a bubble a little bigger than the hull
    const w = info ? Math.max(Math.abs(info.min[0]), Math.abs(info.max[0])) : 6, l = info ? Math.max(Math.abs(info.min[2]), Math.abs(info.max[2])) : 10, h = info ? (info.max[1] - info.min[1]) / 2 : 3;
    const sm = shieldMat();
    const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), sm); shield.scale.set(w * 1.3 + 2, h * 1.7 + 2, l * 1.15 + 2); shield.renderOrder = 8;
    root.add(shield);
    const plumes = d.engines.map((e) => {
      const at = info?.nodes[e]?.at ?? [0, 2, -6];
      const m = new THREE.Mesh(this.plumeGeo, this.plumeMat); m.position.set(at[0], at[1] - cy, at[2]); m.renderOrder = 7;
      const k = d.length / 16;
      root.add(m); return { m, k };
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), gbuf(new THREE.MeshBasicMaterial({ map: this.ringTex.me, transparent: true, depthWrite: false }), 0));
    ring.scale.setScalar(s.r * 3.1); ring.renderOrder = 4; ring.visible = false;
    this.scene.add(root, ring);
    return { s, root, model, cy, turrets, mats, shield, su: sm.uniforms as Record<string, { value: unknown }>, plumes, ring, bank: 0, gone: false, warp: 0, burnT: 0 };
  }

  /** what sits round the arena: the place the fight happens at */
  private backdrop() {
    const s = this.scene, rnd = (() => { let a = 1234; return () => { a = (Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return a / 4294967296; }; })();
    const put = (name: string, x: number, y: number, z: number, sc: number, ry = 0, rx = 0) => { const g = cloneGlb(name); if (!g) return null; g.position.set(x, y, z); g.scale.setScalar(sc); g.rotation.set(rx, ry, 0); s.add(g); return g; };
    const rocks = (n: number, spread: number, y0: number, big: number) => {
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, rr = spread * (0.75 + rnd() * 0.6);
        let x = Math.cos(a) * rr * 1.25, z = Math.sin(a) * rr * 0.85, y = y0 - rnd() * 90;
        // the camera sits south of the plane, looking north: rocks on the near side would block the fight, so they go wide and deep
        if (z > -60) { x = Math.sign(x || 1) * (ARENA.w + 180 + Math.abs(x) * 0.4); y -= 120; }
        put('space/asteroid', x, y, z, big * (0.4 + rnd() * 1.1), rnd() * 6, rnd() * 3);
      }
    };
    if (this.where === 'field' || this.where === 'home') rocks(22, 520, -60, 6);
    else rocks(6, 640, -120, 5);
    if (this.where === 'home') put('space/asteroid', -180, -260, -320, 42, 0.6, 0.2);
    if (this.where === 'station') { const st = put('space/station', 140, -210, -340, 4.2, 0.4); if (st) st.userData.spin = st.getObjectByName('ring'); }
    if (this.where === 'pirate') put('space/pirate_base', 220, -170, -300, 6.5, -0.8);
    if (this.where === 'derelict') {
      for (let i = 0; i < 4; i++) { const g = put(['space/ship_hauler', 'space/ship_tanker', 'space/ship_frigate', 'space/ship_marauder'][i], -300 + i * 190 + rnd() * 60, -80 - rnd() * 60, -260 + rnd() * 120, 1.3, rnd() * 6, 0.4 + rnd() * 0.8); g?.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { const m = (me.material as THREE.MeshLambertMaterial).clone(); m.color = new THREE.Color(0.36, 0.33, 0.31); me.material = gbuf(m, 1); } }); }
      for (let i = 0; i < 14; i++) put('space/debris', (rnd() - 0.5) * 1000, -40 - rnd() * 100, (rnd() - 0.5) * 700, 1 + rnd() * 2, rnd() * 6, rnd() * 3);
    }
    // the arena's edge: faint corner brackets on the battle plane
    const pts: number[] = [], W = ARENA.w, H = ARENA.h, L = 50;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pts.push(sx * W, -4, sz * H, sx * W - sx * L, -4, sz * H, sx * W, -4, sz * H, sx * W, -4, sz * H - sz * L); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    s.add(new THREE.LineSegments(eg, gbuf(new THREE.LineBasicMaterial({ color: 0x4a5a5a, transparent: true, opacity: 0.6 }), 0)));
  }

  // ---------------------------------------------------------------- events -> pictures
  onEvent(e: BEvent) {
    const b = this.b;
    switch (e.k) {
      case 'fire': { const W = WEAPONS[e.w]; this.fx.muzzle(e.x, SHOT_Y, e.z, e.a, W.mass > 30); break; }
      case 'hit': {
        const v = this.vis[e.s]; this.fx.hit(e.x, SHOT_Y, e.z, e.dx, e.dz, e.shield, e.heavy);
        if (v) { const s = v.s, la = s.sang - s.a; (v.su.uHit.value as THREE.Vector3).set(Math.sin(la), 0, Math.cos(la)).normalize(); }
        break;
      }
      case 'boom': {
        this.fx.boom(e.x, 0, e.z, e.size, e.s >= 0 ? b.ships[e.s].vx * 0.5 : 0, e.s >= 0 ? b.ships[e.s].vz * 0.5 : 0);
        const l = this.lights.reduce((a, q) => (q.t < a.t ? q : a)); l.l.position.set(e.x, 18, e.z); l.t = 0.25 + 0.35 * e.size; l.k = 60 * e.size; l.l.intensity = l.k;
        break;
      }
      case 'die': {
        const v = this.vis[e.s]; if (!v) break;
        // what was still bolted on flies off as itself
        for (const d of b.debris) {
          if (d.kind !== 'part' || this.deb.has(d.id) || Math.hypot(d.x - v.s.x, d.z - v.s.z) > v.s.r * 2) continue;
          const o = v.model.getObjectByName(d.node); if (!o) continue;
          o.removeFromParent(); o.position.set(0, 0, 0);
          const h = new THREE.Group(); h.add(o); this.scene.add(h);
          this.deb.set(d.id, { d, o: h, spin: (Math.random() - 0.5) * 2, sink: 0 });
        }
        v.gone = true; v.root.visible = false; v.ring.visible = false;
        break;
      }
      case 'escape': { const v = this.vis[e.s]; if (v) { v.warp = 0.01; this.fx.tear(v.s.x, 0, v.s.z); } break; }
      case 'loose': {
        const v = this.vis[e.s], d = b.debris.find((q) => q.id === e.d); if (!v || !d) break;
        const o = v.model.getObjectByName(e.node);
        let holder: THREE.Object3D;
        if (o) { o.removeFromParent(); o.position.set(0, 0, 0); holder = new THREE.Group(); holder.add(o); this.scene.add(holder); }
        else holder = this.chunk(0, 1);
        this.deb.set(d.id, { d, o: holder, spin: (Math.random() - 0.5) * 1.6, sink: 0 });
        this.fx.tear(d.x, 0, d.z);
        break;
      }
      case 'intercept': this.fx.boom(e.x, 0, e.z, 0.35); break;
      case 'ram': this.fx.hit(e.x, 0, e.z, 0, 0, false, true); break;
      default: break;
    }
  }
  private chunk(k: number, scale: number): THREE.Object3D {
    const tpl = this.chunkTpl[k % Math.max(1, this.chunkTpl.length)];
    const o = tpl ? tpl.clone(true) : new THREE.Group();
    o.scale.setScalar(scale);
    this.scene.add(o);
    return o;
  }
  private cargoModel(loot: Partial<Record<GoodId, number>>) {
    const g = Object.keys(loot)[0] as GoodId | undefined;
    const m = g === 'fuel' ? 'space/cargo_fuel' : g === 'missiles' ? 'space/cargo_parts' : g === 'parts' ? 'space/cargo_parts' : 'space/cargo_salvage';
    const o = cloneGlb(m) ?? new THREE.Group();
    const h = new THREE.Group(); h.add(o); o.scale.setScalar(3.2); o.position.y = -1.6;
    this.scene.add(h); return h;
  }

  // ---------------------------------------------------------------- frame
  sync(dt: number, camFocus: THREE.Vector3) {
    if (!this.ready) return;
    this.t += dt;
    const b = this.b;
    for (const v of this.vis) this.syncShip(v, dt);
    // debris: new chunks get their models; taken ones shrink into the ship that hauled them
    for (const d of b.debris) {
      let q = this.deb.get(d.id);
      if (!q) {
        const o = d.kind === 'cargo' ? this.cargoModel(d.loot) : this.chunk(d.chunk, d.r / 3.2);
        q = { d, o, spin: (Math.random() - 0.5) * 1.2, sink: 0 };
        this.deb.set(d.id, q);
      }
      if (d.taken) {
        q.sink += dt * 3;
        const s = this.vis[d.tractor]?.s;
        if (s) q.o.position.lerp(new THREE.Vector3(s.x, 0, s.z), Math.min(1, dt * 8));
        q.o.scale.multiplyScalar(Math.max(0, 1 - dt * 5));
        if (q.sink > 1) { q.o.removeFromParent(); this.deb.delete(d.id); }
        continue;
      }
      q.o.position.set(d.x, Math.sin(d.age * 0.5 + d.id) * 1.5 - 1, d.z);
      q.o.rotation.set(d.tilt + d.age * q.spin * 0.25, d.a, d.tilt * 0.5);
    }
    for (const [id, q] of this.deb) if (!b.debris.includes(q.d)) { q.o.removeFromParent(); this.deb.delete(id); }
    // tractor beams
    const bp = this.beams.geometry.getAttribute('position') as THREE.BufferAttribute; let nb = 0;
    for (const d of b.debris) {
      if (d.taken || d.tractor < 0 || nb >= 64) continue;
      const s = b.ships[d.tractor]; if (!s) continue;
      bp.setXYZ(nb * 2, s.x, 0.5, s.z); bp.setXYZ(nb * 2 + 1, d.x, 0, d.z); nb++;
      if (Math.random() < 0.5) { const k = Math.random(); this.fx.beam(s.x + (d.x - s.x) * k, 0.3, s.z + (d.z - s.z) * k); }
    }
    bp.needsUpdate = true; this.beams.geometry.setDrawRange(0, nb * 2);
    (this.beams.material as THREE.LineBasicMaterial).opacity = 0.45 + 0.35 * Math.sin(this.t * 14);
    // tracers
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (const sh of b.shots) {
      if (!sh.alive || n >= 1200) continue;
      const sp = Math.hypot(sh.vx, sh.vz) || 1, a = Math.atan2(sh.vx, sh.vz);
      const heavy = sh.w === 'heavy_cannon', len = heavy ? 11 : sh.w === 'pd_gun' ? 5 : 7.5, wd = heavy ? 1.1 : 0.55;
      P.set(sh.x - sh.vx / sp * len * 0.5, SHOT_Y, sh.z - sh.vz / sp * len * 0.5); Q.setFromAxisAngle(up, a); S.set(wd, wd, len);
      M.compose(P, Q, S); this.shots.setMatrixAt(n, M);
      if (heavy) C.setRGB(2.4, 1.0, 0.45); else if (sh.side === 0) C.setRGB(1.5, 2.2, 1.7); else C.setRGB(2.4, 1.7, 0.7);
      if (sh.w === 'pd_gun') C.setRGB(2.2, 2.2, 2.0);
      this.shots.setColorAt(n, C); n++;
    }
    this.shots.count = n; this.shots.instanceMatrix.needsUpdate = true; if (this.shots.instanceColor) this.shots.instanceColor.needsUpdate = true;
    // missiles
    for (const m of b.missiles) {
      let q = this.msl.get(m.id);
      if (!q) { const o = cloneGlb('space/missile') ?? new THREE.Group(); o.scale.setScalar(2.4); const h = new THREE.Group(); h.add(o); o.position.y = -0.9; this.scene.add(h); q = { o: h, seen: true }; this.msl.set(m.id, q); }
      q.seen = true;
      q.o.position.set(m.x, SHOT_Y, m.z); q.o.rotation.set(0, m.a, 0);
      this.fx.trail(m.x - Math.sin(m.a) * 3, SHOT_Y, m.z - Math.cos(m.a) * 3, m.vx, m.vz);
    }
    for (const [id, q] of this.msl) { if (!q.seen) { q.o.removeFromParent(); this.msl.delete(id); } else q.seen = false; }
    // flash lights
    for (const l of this.lights) { if (l.t > 0) { l.t -= dt; l.l.intensity = Math.max(0, l.k * l.t * 3); } else l.l.intensity = 0; }
    // the move marker and the lines to where the selected ships are going
    this.markerT += dt;
    this.marker.visible = this.markerT < 1.2;
    if (this.marker.visible) { const k = this.markerT / 1.2; this.marker.scale.setScalar(1.4 - 0.5 * Math.min(1, k * 4)); this.marker.rotation.y = this.t * 1.5; }
    const gp = this.goals.geometry.getAttribute('position') as THREE.BufferAttribute; let ng = 0;
    for (const i of this.sel) {
      const s = b.ships[i]; if (!s || !s.alive || ng >= 16) continue;
      let gx: number | null = null, gz = 0;
      if (s.order.k === 'move') { gx = s.order.x; gz = s.order.z; }
      else if (s.order.k === 'attack') { const t = b.ships[s.order.t]; if (t) { gx = t.x; gz = t.z; } }
      if (gx === null) continue;
      gp.setXYZ(ng * 2, s.x, -2, s.z); gp.setXYZ(ng * 2 + 1, gx, -2, gz); ng++;
    }
    gp.needsUpdate = true; this.goals.geometry.setDrawRange(0, ng * 2); this.goals.computeLineDistances();
    // the station's ring turns
    this.scene.traverse((o) => { const r = o.userData.spin as THREE.Object3D | undefined; if (r) r.rotation.y += dt * 0.05; });
    this.fx.update(dt);
    void camFocus;
  }
  private syncShip(v: ShipVis, dt: number) {
    const s = v.s, d = CLASSES[s.cls];
    if (v.gone) return;
    if (s.escaped) {
      // the jump: a stretch along the bow, a flash, gone
      v.warp += dt;
      v.root.scale.set(Math.max(0.05, 1 - v.warp * 2), 1, 1 + v.warp * 30);
      v.root.position.x += Math.sin(s.a) * dt * 600; v.root.position.z += Math.cos(s.a) * dt * 600;
      if (v.warp > 0.5) { v.gone = true; v.root.visible = false; v.ring.visible = false; }
      return;
    }
    v.root.position.set(s.x, 0, s.z);
    v.bank += ((-s.va * 0.35) - v.bank) * Math.min(1, dt * 4);
    v.root.rotation.set(Math.max(-0.1, Math.min(0.1, -s.thrust * 0.04)), s.a, v.bank);
    s.guns.forEach((g, i) => { const t = v.turrets[i]; if (t) t.o.rotation.y = t.base + g.aim; });
    // engines: plume length with thrust, a flicker
    const th = Math.max(0, s.thrust);
    for (const p of v.plumes) { const L = (1.5 + th * 7 + Math.random() * 0.8) * p.k, W = (0.9 + th * 0.5) * p.k; p.m.scale.set(W, W, L); p.m.visible = L > 0.2; }
    // shield
    const sf = s.maxShield ? s.shield / s.maxShield : 0;
    v.su.uA.value = sf > 0 ? 0.12 + sf * 0.22 : 0; v.su.uFlash.value = s.sflash; v.su.uT.value = this.t; v.su.uDown.value = sf <= 0 && s.sflash > 0 ? s.sflash : 0;
    v.shield.visible = sf > 0 || s.sflash > 0.05;
    // paint: darker as the hull goes; a hot flash on a hull hit
    const hf = Math.max(0, s.hull / s.maxHull), dark = 1 - Math.pow(1 - hf, 1.3) * 0.55;
    for (const m of v.mats) { m.color.setRGB(dark, dark * 0.96, dark * 0.93); m.emissive.setRGB(s.hflash * 0.9, s.hflash * 0.4, s.hflash * 0.12); }
    // a wounded hull smokes and spits embers from somewhere along its length
    if (hf < 0.6) {
      v.burnT += dt;
      while (v.burnT > 0.05) {
        v.burnT -= 0.05;
        const along = (Math.random() - 0.5) * d.length * 0.7, side = (Math.random() - 0.5) * d.radius * 0.6;
        const x = s.x + Math.sin(s.a) * along + Math.cos(s.a) * side, z = s.z + Math.cos(s.a) * along - Math.sin(s.a) * side;
        this.fx.burn(x, 1, z, s.vx, s.vz, (0.6 - hf) * 1.8);
      }
    }
    // rings
    const sel = this.sel.has(s.i), hov = this.hover === s.i, tgt = this.targeted.has(s.i);
    v.ring.visible = sel || hov || tgt || s.side === 1;
    const rm = v.ring.material as THREE.MeshBasicMaterial;
    const want = tgt ? this.ringTex.tgt : sel ? this.ringTex.sel : hov ? this.ringTex.hov : s.side === 1 ? this.ringTex.foe : this.ringTex.me;
    if (rm.map !== want) { rm.map = want; rm.needsUpdate = true; }
    rm.opacity = s.side === 1 && !tgt && !hov ? 0.35 : 1;
    v.ring.position.set(s.x, -4, s.z); v.ring.rotation.y = sel || tgt ? this.t * 0.6 : 0;
  }
  /** a move order's marker */
  mark(x: number, z: number) { this.marker.position.set(x, -3, z); this.markerT = 0; }
  /** a ship's world position for tags */
  shipAt(i: number, out: THREE.Vector3) { const s = this.b.ships[i]; return out.set(s.x, CLASSES[s.cls].radius * 0.6 + 4, s.z); }
  resize(h: number, fov: number) { this.fx.scale(h, fov); }
  dispose() {
    this.fx.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.ShaderMaterial).isShaderMaterial) (m.material as THREE.Material).dispose(); });
    for (const v of this.vis) for (const m of v.mats) m.dispose();
    this.shots.geometry.dispose(); (this.shots.material as THREE.Material).dispose();
    this.plumeGeo.dispose(); this.plumeMat.dispose();
    for (const t of Object.values(this.ringTex)) t.dispose();
  }
}
