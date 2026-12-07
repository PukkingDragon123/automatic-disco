// INVERTEBRATES in the world (fauna): swarms and solitary giants that live by their species' habits.
// SWARMS (one InstancedMesh each): glimmerflies rest in the grass by day and rise at dusk, drifting and flashing, the
// males' flashes pulling their neighbours' rhythm until the swarm pulses as one (pulse-coupled oscillators, as the
// synchronous fireflies do) while the females answer from the grass after a delay; sailwings flutter (erratic
// heading, a bob with each wingbeat) from flower to flower and sit with their wings closed over the back, opening them
// to bask; glass darters perch on a reed tip with their wings flat, sally out over the water in fast darts and hovers
// and chase rival males; weaver ants walk their scent trail between the nest and food, tripod-gaited, pausing to
// antennate when they meet. GIANTS (skinned): walk with their real gaits (a beetle's alternating tripods, a scorpion's
// alternating tetrapods, a centipede's metachronal wave with the body's undulation, an octopus's arm waves), rest
// out of their active hours, feed, answer a threat their way (the beetle rears and hisses with its elytra up, the
// scorpion raises its chelae and strikes, spraying venom, the centipede rears with its forcipules open, the octopus
// flashes its rings, inks and flees) and court a partner with their species' display. Nothing here hurts anyone
// (V9 pacing: the first region's fauna only threatens).
//
//   new Invert(host); inv.populate(biome, landing?) | inv.addSwarm(id, x, z, n?) | inv.addGiant(id, x, z)
//   inv.update(dt), inv.swarms, inv.giants, inv.capture(giant | [swarm, i]) -> Specimen (emits 'fauna-specimen')
//   inv.threaten(giant, x, z), inv.display(giant, partner?), inv.night (null: the sky decides; true/false forces it)
import * as THREE from 'three';
import type { FaunaHost } from '../abilities/host';
import type { BiomeKey } from '../../world/region';
import { BUGS, bugsFor, type BugSpecies } from './species';
import { BUG_MODELS } from './bugs.gen';
import { loadBug, makeSwarmMesh, makeGiantMesh, nightGlow, type SwarmMesh, type GiantMesh, type SwarmLook } from './model';
import { play } from '../abilities/sounds';
import { cloud, jet, dust } from '../abilities/fx';
import { daylight } from '../../game/daylight';
import { moveTime, type Move } from '../courtship/defs';
import { specimenOf, type Specimen } from './splice';
import { gbufNone } from '../../gfx/gbuf';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;
const angDiff = (a: number, b: number) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

/** how each swarm species' wings and legs move (model.ts SwarmLook) */
const LOOK: Record<string, SwarmLook> = {
  glimmerfly: { hz: 9, amp: 0.75, bias: 0.25, rest: -0.05, lag: 0.5, stride: 0, lift: 0, step: 0 },
  sailwing: { hz: 5.5, amp: 0.95, bias: 0.5, rest: 1.42, lag: 0.15, stride: 0, lift: 0, step: 0 },
  glassdarter: { hz: 21, amp: 0.42, bias: 0.08, rest: 0.0, lag: 1.7, stride: 0, lift: 0, step: 0 },
  weaverant: { hz: 0, amp: 0, bias: 0, rest: 0, lag: 0, stride: 0.007, lift: 0.005, step: 3.2 },
};

export interface Bug1 {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; roll: number;
  mode: 'fly' | 'perch' | 'walk' | 'hover'; t: number; wait: number; ph: number; s: number; male: boolean;
  tx: number; ty: number; tz: number; flight: number; glow: number;
  /** firefly: oscillator (0..1, flashes at 1), flash timer, an answer pending; ant: trail position and direction */
  osc: number; flashT: number; answer: number; u: number; dir: number; off: number; gait: number;
  darts: number; dead?: boolean;
}
export interface Swarm {
  id: number; sp: BugSpecies; look: SwarmLook; sm: SwarmMesh | null; bugs: Bug1[]; cx: number; cz: number; r: number;
  /** ants: the trail (x, y, z every half metre) and its length */
  trail: THREE.Vector3[] | null; len: number;
  halo: THREE.Points | null; t: number; threatT: number; callT: number;
  /** the swarm's flash rhythm (fireflies: seconds per cycle) */
  period: number;
  /** bugs drawn this frame */
  n: number;
}
export type GiantState = 'rest' | 'walk' | 'feed' | 'threat' | 'display' | 'flee';
export interface Giant {
  id: number; sp: BugSpecies; m: GiantMesh | null; male: boolean; scale: number;
  x: number; y: number; z: number; yaw: number; pitch: number; speed: number;
  state: GiantState; t: number; dur: number; tx: number; tz: number; homeX: number; homeZ: number;
  /** gait phase, the walk's amount 0..1 */
  ph: number; walk: number;
  /** pose channels 0..1 (eased): rear, open (elytra, chelae, forcipules, papillae), buzz (wings), strike, drum, wave, judder */
  pose: { rear: number; open: number; buzz: number; strike: number; drum: number; wave: number; judder: number };
  want: { rear: number; open: number; buzz: number; strike: number; drum: number; wave: number; judder: number };
  cdThreat: number; from: { x: number; z: number } | null;
  disp: { i: number; t: number; to: Giant | null; moves: Move[] } | null;
  /** octopus: each arm's outward direction (from the arm root bone) */
  arms?: THREE.Vector3[];
  glowPulse: number; flashHz?: number; dead?: boolean;
}

let haloTex: THREE.Texture | null = null;
function haloTexture() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d')!;
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _ax = new THREE.Vector3(), _cam = new THREE.Vector3(), _ctr = new THREE.Vector3(), _v2 = new THREE.Vector2();
const HALO_C = new THREE.Color(0xeecc8e);

export class Invert {
  swarms: Swarm[] = [];
  giants: Giant[] = [];
  readonly group = new THREE.Group();
  private nid = 1;
  time = 0;
  log: string[] = [];
  /** null: the sky decides; true / false forces night / day (QA) */
  night: boolean | null = null;
  /** displays are more frequent in the breeding season */
  season = 1;
  constructor(readonly host: FaunaHost) {
    this.group.name = 'fauna-invertebrates';
    host.world.scene.add(this.group);
  }
  private R() { return this.host.world.region; }
  private isNight() { return this.night ?? daylight.k < 0.42; }
  private ground(x: number, z: number) { return this.R().heightAt(x, z); }

  // ---------------------------------------------------------------------------------------------------- spawning
  /** the biome's invertebrates: a swarm or two of each swarm species, a giant or two (none near the landing) */
  populate(biome: BiomeKey, landing?: { x: number; z: number }) {
    const R = this.R();
    for (const sp of bugsFor(biome)) {
      const n = sp.kind === 'swarm' ? (sp.habit === 'trail' ? 2 : 2) : Math.round(rnd(sp.count[0], sp.count[1]));
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 40; k++) {
          const x = rnd(10, R.N - 10), z = rnd(10, R.N - 10);
          if (R.isWater(x, z) || R.isSolid(x, z)) continue;
          if (landing && Math.hypot(x - landing.x, z - landing.z) < (sp.kind === 'giant' ? (sp.gentle ? 30 : 55) : 12)) continue;
          if (sp.habit === 'darter' || sp.id === 'mirecrawler') { if (!this.nearWater(x, z, 12)) continue; }
          if (sp.kind === 'giant') { this.addGiant(sp.id, x, z); break; }
          if (this.swarms.some((s) => Math.hypot(s.cx - x, s.cz - z) < 14)) continue;
          this.addSwarm(sp.id, x, z);
          break;
        }
      }
    }
  }
  private nearWater(x: number, z: number, r: number) {
    const R = this.R();
    for (let a = 0; a < TAU; a += TAU / 12) for (const d of [r * 0.35, r * 0.7, r]) if (R.isWater(x + Math.cos(a) * d, z + Math.sin(a) * d)) return true;
    return false;
  }
  private waterNear(x: number, z: number, r: number): [number, number] | null {
    const R = this.R();
    for (let k = 0; k < 30; k++) { const a = rnd(0, TAU), d = rnd(1, r), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (px > 2 && pz > 2 && px < R.N - 2 && pz < R.N - 2 && R.isWater(px, pz)) return [px, pz]; }
    return null;
  }
  addSwarm(id: string, x: number, z: number, n?: number): Swarm | null {
    const sp = BUGS[id];
    if (!sp || sp.kind !== 'swarm') return null;
    void loadBug(id);
    const count = n ?? Math.round(rnd(sp.count[0], sp.count[1]));
    const s: Swarm = { id: this.nid++, sp, look: LOOK[id], sm: null, bugs: [], cx: x, cz: z, r: sp.habit === 'darter' ? 9 : sp.habit === 'flutter' ? 8 : 6,
      trail: null, len: 0, halo: null, n: 0, t: 0, threatT: rnd(0, 1), callT: rnd(2, 8), period: rnd(1.6, 2.4) };
    if (sp.habit === 'trail') this.layTrail(s);
    for (let i = 0; i < count; i++) {
      const b: Bug1 = { x, y: this.ground(x, z), z, vx: 0, vy: 0, vz: 0, yaw: rnd(0, TAU), pitch: 0, roll: 0, mode: 'perch', t: rnd(0, 5), wait: rnd(0, 4), ph: rnd(0, TAU),
        s: rnd(0.85, 1.15), male: sp.habit === 'lantern' ? i % 3 !== 0 : i % 2 === 0, tx: x, ty: 0, tz: z, flight: 0, glow: 0,
        osc: Math.random(), flashT: 0, answer: -1, u: 0, dir: Math.random() < 0.5 ? 1 : -1, off: rnd(-0.07, 0.07), gait: 0, darts: 0 };
      this.perchSpot(s, b, true);
      if (s.trail) b.u = rnd(0, s.len);
      s.bugs.push(b);
    }
    this.swarms.push(s);
    return s;
  }
  /** an ant trail: from a nest at a tree's foot to food (a plant, a carcass), winding, half-metre samples */
  private layTrail(s: Swarm) {
    const R = this.R();
    const a = rnd(0, TAU), L = rnd(9, 15);
    const P: [number, number][] = [[s.cx, s.cz]];
    let x = s.cx, z = s.cz, h = a;
    for (let k = 0; k < 5; k++) { h += rnd(-0.6, 0.6); x = clamp(x + Math.cos(h) * L / 5, 3, R.N - 3); z = clamp(z + Math.sin(h) * L / 5, 3, R.N - 3); P.push([x, z]); }
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k < P.length - 1; k++) {
      const [x0, z0] = P[k], [x1, z1] = P[k + 1], d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.5));
      for (let j = 0; j < n; j++) { const f = j / n, px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f; pts.push(new THREE.Vector3(px, this.ground(px, pz), pz)); }
    }
    const [xe, ze] = P[P.length - 1]; pts.push(new THREE.Vector3(xe, this.ground(xe, ze), ze));
    s.trail = pts; s.len = (pts.length - 1) * 0.5;
  }
  private trailAt(s: Swarm, u: number, out: THREE.Vector3, dir?: THREE.Vector3) {
    const T = s.trail!, f = clamp(u / 0.5, 0, T.length - 1.001), i = Math.floor(f), k = f - i;
    out.copy(T[i]).lerp(T[i + 1], k);
    if (dir) dir.copy(T[i + 1]).sub(T[i]).normalize();
    return out;
  }
  /** where a bug of this swarm sits: a flower or a plant's top (butterflies), the grass (fireflies), a reed tip by the
   *  water (darters) */
  private perchSpot(s: Swarm, b: Bug1, snap = false) {
    const R = this.R(), F = this.host.world.flora;
    let x = s.cx + rnd(-s.r, s.r) * 0.7, z = s.cz + rnd(-s.r, s.r) * 0.7, y = 0;
    if (s.sp.habit === 'flutter' || s.sp.habit === 'darter') {
      let best: [number, number, number] | null = null;
      F.near(x, z, 4, (i) => { if (best) return; const c = F.crown(i); if (c.h < 0.25 || c.h > (s.sp.habit === 'darter' ? 2.2 : 2.6)) return; best = [F.x[i], F.z[i], c.h]; });
      if (best) { const bb = best as [number, number, number]; x = bb[0] + rnd(-0.08, 0.08); z = bb[1] + rnd(-0.08, 0.08); y = bb[2] * rnd(0.85, 1); }
      else y = s.sp.habit === 'darter' ? rnd(0.5, 0.9) : rnd(0.1, 0.3);
    } else if (s.sp.habit === 'lantern') y = rnd(0.05, 0.35);
    x = clamp(x, 2, R.N - 2); z = clamp(z, 2, R.N - 2);
    b.tx = x; b.tz = z; b.ty = this.ground(x, z) + y;
    if (snap) { b.x = x; b.z = z; b.y = b.ty; b.mode = 'perch'; }
  }
  addGiant(id: string, x: number, z: number): Giant | null {
    const sp = BUGS[id];
    if (!sp || sp.kind !== 'giant') return null;
    void loadBug(id);
    const z0 = { rear: 0, open: 0, buzz: 0, strike: 0, drum: 0, wave: 0, judder: 0 };
    const g: Giant = { id: this.nid++, sp, m: null, male: this.giants.filter((o) => o.sp === sp).length % 2 === 0, scale: rnd(0.88, 1.12),
      x, y: this.ground(x, z), z, yaw: rnd(0, TAU), pitch: 0, speed: 0, state: 'rest', t: 0, dur: rnd(2, 6), tx: x, tz: z, homeX: x, homeZ: z,
      ph: rnd(0, TAU), walk: 0, pose: { ...z0 }, want: { ...z0 }, cdThreat: 0, from: null, disp: null, glowPulse: 0 };
    this.giants.push(g);
    return g;
  }

  // ---------------------------------------------------------------------------------------------------- the step
  update(dt: number) {
    this.time += dt;
    const see = this.host.seen ?? (() => true);
    for (const s of this.swarms) {
      if (!s.sm) this.build(s);
      if (dt > 0) this.stepSwarm(s, dt);
      if (s.sm) { const v = see(s.cx, s.cz); s.sm.mesh.visible = v; if (s.halo) s.halo.visible = v; if (v) this.drawSwarm(s); }
    }
    for (const g of this.giants) {
      if (!g.m) { g.m = makeGiantMesh(g.sp.id); if (g.m) { this.group.add(g.m.root); this.armsOf(g); } }
      if (dt > 0) this.stepGiant(g, dt);
      if (g.m) { const v = see(g.x, g.z); g.m.root.visible = v; if (v) this.drawGiant(g, dt); }
    }
  }
  private build(s: Swarm) {
    const sm = makeSwarmMesh(s.sp.id, Math.max(1, s.bugs.length), s.look);
    if (!sm) return;
    s.sm = sm;
    sm.mesh.name = 'swarm-' + s.sp.id;
    // culled by the instances' bounding sphere; and once a bug would be under a couple of pixels on screen the swarm
    // draws nothing (the fireflies' halos still do)
    sm.mesh.frustumCulled = true;
    const rec = BUG_MODELS[s.sp.id], size = Math.max(rec?.length ?? 0.05, rec?.width ?? 0.05);
    sm.mesh.onBeforeRender = (r, _sc, cam) => {
      const e = cam.projectionMatrix.elements;
      if (e[15] !== 0) { sm.mesh.count = s.n; return; } // (the sun's shadow pass)
      const d = Math.max(0.01, _cam.setFromMatrixPosition(cam.matrixWorld).distanceTo(_ctr.set(s.cx, this.ground(s.cx, s.cz), s.cz)));
      sm.mesh.count = (size * e[5] * 0.5 * r.getDrawingBufferSize(_v2).y) / d < 1.6 ? 0 : s.n;
    };
    this.group.add(sm.mesh);
    if (s.sp.habit === 'lantern') {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(s.bugs.length * 3), 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(s.bugs.length * 3), 3));
      const mat = new THREE.PointsMaterial({ map: haloTexture(), size: 0.55, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      // (additive: it writes nothing into the G-buffer's normals)
      s.halo = new THREE.Points(geo, gbufNone(mat));
      s.halo.frustumCulled = false;
      s.halo.renderOrder = 5;
      this.group.add(s.halo);
    }
  }

  // ---------------------------------------------------------------------------------------------------- swarms
  private stepSwarm(s: Swarm, dt: number) {
    s.t += dt;
    const night = this.isNight(), sp = s.sp;
    // a threat flushes them (fireflies scatter, butterflies and darters fly up; ants carry on)
    s.threatT -= dt;
    if (s.threatT <= 0 && sp.habit !== 'trail') {
      s.threatT = 0.5;
      let th: { x: number; z: number } | null = null;
      this.host.world.near(s.cx, s.cz, s.r + sp.shy, (c) => { if (!th && !c.dead && Math.hypot(c.vx, c.vz) > 0.5) th = c; });
      if (th) this.flushSwarm(s, th);
    }
    s.callT -= dt;
    if (s.callT <= 0 && sp.call) {
      s.callT = sp.call.every * rnd(0.7, 1.4);
      const awake = sp.active === 'night' ? night : sp.active === 'day' ? !night : true;
      const v = this.host.audible(s.cx, s.cz);
      if (awake && v > 0.08) play(sp.call.snd, sp.call.k * rnd(0.9, 1.1), v * 0.5);
    }
    const flashed: Bug1[] = [];
    for (const b of s.bugs) {
      if (b.dead) continue;
      b.t += dt;
      switch (sp.habit) {
        case 'lantern': this.firefly(s, b, dt, night, flashed); break;
        case 'flutter': this.butterfly(s, b, dt, night); break;
        case 'darter': this.darter(s, b, dt, night); break;
        case 'trail': this.ant(s, b, dt); break;
      }
    }
    // fireflies: a flash advances the neighbours' oscillators (they fall into step); a female answers a male after her delay
    for (const f of flashed) for (const b of s.bugs) {
      if (b === f || b.dead || b.mode === 'perch' && b.male) continue;
      const d = Math.hypot(b.x - f.x, b.z - f.z);
      if (d > 5) continue;
      if (b.male) b.osc = Math.min(0.999, b.osc + 0.07 * (1 - d / 5));
      else if (f.male && b.answer < 0 && Math.random() < 0.5) b.answer = 0.55;
    }
  }
  private flushSwarm(s: Swarm, from: { x: number; z: number }) {
    for (const b of s.bugs) {
      if (b.dead || s.sp.habit === 'trail') continue;
      if (s.sp.habit === 'lantern' && !this.isNight()) continue;
      const a = Math.atan2(b.z - from.z, b.x - from.x) + rnd(-0.6, 0.6), d = rnd(4, 8);
      b.mode = 'fly'; b.wait = rnd(3, 6);
      b.tx = clamp(b.x + Math.cos(a) * d, 2, this.R().N - 2); b.tz = clamp(b.z + Math.sin(a) * d, 2, this.R().N - 2); b.ty = this.ground(b.tx, b.tz) + rnd(1.5, 3.5);
    }
    if (s.sp.habit !== 'lantern') { const v = this.host.audible(s.cx, s.cz); if (v > 0.05) play('bug-wing', rnd(0.9, 1.2), v * 0.6); }
  }
  /** steer toward (tx, ty, tz) at speed with turn smoothing */
  private steer(b: Bug1, speed: number, dt: number, k = 2.5) {
    _v.set(b.tx - b.x, b.ty - b.y, b.tz - b.z);
    const d = _v.length();
    if (d > 1e-4) _v.multiplyScalar(Math.min(speed, d / Math.max(dt, 1e-3)) / d);
    const a = 1 - Math.exp(-k * dt);
    b.vx += (_v.x - b.vx) * a; b.vy += (_v.y - b.vy) * a; b.vz += (_v.z - b.vz) * a;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const h = Math.hypot(b.vx, b.vz);
    if (h > 0.05) b.yaw += angDiff(b.yaw, Math.atan2(b.vx, b.vz)) * Math.min(1, dt * 8);
    b.pitch += (-Math.atan2(b.vy, Math.max(0.2, h)) * 0.6 - b.pitch) * Math.min(1, dt * 5);
    return d;
  }
  private firefly(s: Swarm, b: Bug1, dt: number, night: boolean, flashed: Bug1[]) {
    if (!night) {
      // by day: down in the grass, dark
      if (b.mode !== 'perch') { this.perchSpot(s, b); b.mode = 'fly'; if (this.steer(b, 1, dt) < 0.1) b.mode = 'perch'; }
      b.flight = b.mode === 'perch' ? 0 : 1; b.glow = 0;
      return;
    }
    // at night the males drift and flash; the females sit low and answer
    if (b.male) {
      if (b.mode === 'perch') { b.mode = 'fly'; b.wait = 0; }
      b.wait -= dt;
      if (b.wait <= 0 || Math.hypot(b.tx - b.x, b.tz - b.z) < 0.3) {
        b.wait = rnd(2, 5);
        b.tx = s.cx + rnd(-s.r, s.r); b.tz = s.cz + rnd(-s.r, s.r);
        b.ty = this.ground(b.tx, b.tz) + rnd(0.4, 2.4);
      }
      this.steer(b, 0.4 + 0.5 * (b.s - 0.85), dt, 1.2);
      b.y = Math.max(b.y, this.ground(b.x, b.z) + 0.15);
      b.flight = 1;
      b.osc += dt / s.period;
      if (b.osc >= 1) { b.osc = 0; b.flashT = 0.32; flashed.push(b); }
    } else {
      b.flight = 0;
      if (b.answer >= 0) { b.answer -= dt; if (b.answer < 0) b.flashT = 0.22; }
    }
    b.flashT = Math.max(0, b.flashT - dt);
    const fl = b.flashT > 0 ? Math.sin((b.flashT / 0.32) * Math.PI) : 0;
    b.glow = 0.12 + fl * 1.6;
  }
  private butterfly(s: Swarm, b: Bug1, dt: number, night: boolean) {
    if (night) {
      if (b.mode !== 'perch') { if (this.steer(b, 1.2, dt) < 0.08) b.mode = 'perch'; b.flight = 1; return; }
      b.flight = 0; return;
    }
    b.wait -= dt;
    if (b.mode === 'perch') {
      // sitting on a flower: wings closed over the back, opened now and then to bask
      b.flight = Math.max(0, Math.sin(b.t * 0.7 + b.ph)) > 0.85 ? 0.25 : 0;
      b.y = b.ty;
      if (b.wait <= 0) { b.mode = 'fly'; b.wait = rnd(4, 10); this.wander(s, b, 1.0, 2.5); }
      return;
    }
    b.flight = 1;
    // erratic: the heading jinks, the body bobs with each stroke
    if (Math.random() < dt * 1.5) this.wander(s, b, 0.6, 2.2);
    const d = this.steer(b, s.sp.speed * (0.7 + 0.3 * Math.sin(b.t * 3 + b.ph)), dt, 3);
    b.y += Math.sin(b.t * s.look.hz * TAU + b.ph) * 0.15 * dt * 6;
    b.y = Math.max(b.y, this.ground(b.x, b.z) + 0.15);
    b.roll = Math.sin(b.t * 2.3 + b.ph) * 0.25;
    if (b.wait <= 0 && b.mode === 'fly') { b.mode = 'walk'; this.perchSpot(s, b); }
    if (b.mode === 'walk' && d < 0.06) { b.mode = 'perch'; b.vx = b.vy = b.vz = 0; b.wait = rnd(3, 12); b.roll = 0; b.pitch = 0; }
  }
  private wander(s: Swarm, b: Bug1, hmin: number, hmax: number) {
    const a = rnd(0, TAU), d = rnd(1, s.r);
    b.tx = clamp(s.cx + Math.cos(a) * d, 2, this.R().N - 2); b.tz = clamp(s.cz + Math.sin(a) * d, 2, this.R().N - 2);
    b.ty = this.ground(b.tx, b.tz) + rnd(hmin, hmax);
  }
  private darter(s: Swarm, b: Bug1, dt: number, night: boolean) {
    b.wait -= dt;
    if (b.mode === 'perch') {
      b.flight = 0; b.y = b.ty; b.pitch *= 0.9; b.roll = 0;
      if (!night && b.wait <= 0) { b.mode = 'fly'; b.darts = Math.round(rnd(3, 7)); this.dartTarget(s, b); }
      return;
    }
    b.flight = 1;
    if (b.mode === 'hover') {
      b.vx *= 0.8; b.vz *= 0.8; b.vy *= 0.8;
      b.x += b.vx * dt; b.z += b.vz * dt;
      b.y += Math.sin(b.t * 7) * 0.02 * dt * 10;
      b.yaw += Math.sin(b.t * 2.1 + b.ph) * dt * 0.8;
      if (b.wait <= 0) { b.mode = 'fly'; if (--b.darts <= 0 || night) { this.perchSpot(s, b); b.darts = 0; } else this.dartTarget(s, b); }
      return;
    }
    const d = this.steer(b, s.sp.speed * (b.darts <= 0 ? 0.5 : 1), dt, 6);
    b.y = Math.max(b.y, this.ground(b.x, b.z) + 0.25);
    b.roll = clamp(angDiff(b.yaw, Math.atan2(b.tx - b.x, b.tz - b.z)) * 0.6, -0.6, 0.6);
    if (d < 0.15) {
      if (b.darts <= 0) { b.mode = 'perch'; b.wait = rnd(3, 9); b.vx = b.vy = b.vz = 0; }
      else { b.mode = 'hover'; b.wait = rnd(0.4, 1.4); }
    }
    // a rival male close by: a chase
    if (b.male && Math.random() < dt * 0.4) for (const o of s.bugs) if (o !== b && o.male && !o.dead && o.mode !== 'perch' && Math.hypot(o.x - b.x, o.z - b.z) < 2.5) { b.tx = o.x; b.tz = o.z; b.ty = o.y + 0.3; o.mode = 'fly'; this.dartTarget(s, o); break; }
  }
  private dartTarget(s: Swarm, b: Bug1) {
    const w = this.waterNear(s.cx, s.cz, s.r) ?? [s.cx + rnd(-s.r, s.r), s.cz + rnd(-s.r, s.r)];
    b.tx = clamp(w[0], 2, this.R().N - 2); b.tz = clamp(w[1], 2, this.R().N - 2);
    const R = this.R();
    b.ty = (R.isWater(b.tx, b.tz) ? Math.max(R.water, R.riverAt(b.tx, b.tz)) : this.ground(b.tx, b.tz)) + rnd(0.4, 1.8);
  }
  private ant(s: Swarm, b: Bug1, dt: number) {
    b.flight = 0;
    if (b.wait > 0) { b.wait -= dt; b.gait = 0; }
    else {
      const v = s.sp.speed * b.s;
      b.u += b.dir * v * dt;
      b.gait = v / 0.22;
      if (b.u <= 0 || b.u >= s.len) { b.u = clamp(b.u, 0, s.len); b.dir = -b.dir; b.wait = rnd(0.6, 2.5); }
      // meeting one coming the other way: antennate
      if (Math.random() < dt * 2) for (const o of s.bugs) if (o !== b && o.dir !== b.dir && Math.abs(o.u - b.u) < 0.05) { b.wait = o.wait = rnd(0.3, 0.7); break; }
    }
    this.trailAt(s, b.u, _p, _v);
    const side = b.off + Math.sin(b.u * 9 + b.ph) * 0.025;
    b.x = _p.x - _v.z * side; b.z = _p.z + _v.x * side;
    b.y = this.ground(b.x, b.z) + 0.002;
    const yaw = Math.atan2(_v.x * b.dir, _v.z * b.dir) + Math.sin(b.t * 5 + b.ph) * 0.15;
    b.yaw += angDiff(b.yaw, yaw) * Math.min(1, dt * 10);
    b.pitch = -Math.atan2(_v.y * b.dir, 1) * 0.5;
  }
  private drawSwarm(s: Swarm) {
    const sm = s.sm!, A = sm.anim.array as Float32Array, rec = BUG_MODELS[s.sp.id];
    sm.u.uTime.value = this.time;
    sm.u.uGlowK.value = 1;
    const halo = s.halo, hp = halo ? (halo.geometry.getAttribute('position').array as Float32Array) : null, hc = halo ? (halo.geometry.getAttribute('color').array as Float32Array) : null;
    const lamp = rec?.sockets.lamp?.pos;
    let n = 0;
    for (let i = 0; i < s.bugs.length; i++) {
      const b = s.bugs[i];
      if (b.dead) continue;
      _q.setFromEuler(_e.set(b.pitch, b.yaw, b.roll, 'YXZ'));
      _p.set(b.x, b.y, b.z);
      _s.setScalar(b.s);
      sm.mesh.setMatrixAt(n, _m.compose(_p, _q, _s));
      A[n * 4] = b.ph; A[n * 4 + 1] = b.flight; A[n * 4 + 2] = b.glow; A[n * 4 + 3] = b.gait;
      if (hp && hc) {
        _v.set(lamp?.[0] ?? 0, lamp?.[1] ?? 0, lamp?.[2] ?? 0).multiplyScalar(b.s).applyQuaternion(_q).add(_p);
        hp[n * 3] = _v.x; hp[n * 3 + 1] = _v.y; hp[n * 3 + 2] = _v.z;
        const k = Math.max(0, b.glow - 0.1) * 0.9;
        hc[n * 3] = HALO_C.r * k; hc[n * 3 + 1] = HALO_C.g * k; hc[n * 3 + 2] = HALO_C.b * k;
      }
      n++;
    }
    sm.mesh.count = s.n = n;
    sm.mesh.instanceMatrix.needsUpdate = true;
    if (n) sm.mesh.computeBoundingSphere();
    sm.anim.needsUpdate = true;
    if (halo) { halo.geometry.setDrawRange(0, n); halo.geometry.getAttribute('position').needsUpdate = true; halo.geometry.getAttribute('color').needsUpdate = true; }
  }

  // ---------------------------------------------------------------------------------------------------- giants
  private armsOf(g: Giant) {
    if (g.sp.id !== 'mirecrawler' || !g.m) return;
    g.arms = [];
    for (let i = 0; i < 8; i++) { const b = g.m.bone[`a${i}_0`]; g.arms.push(b ? new THREE.Vector3(b.position.x, 0, b.position.z).normalize() : new THREE.Vector3(0, 0, 1)); }
  }
  private awake(g: Giant) {
    const n = this.isNight();
    return g.sp.active === 'any' || (g.sp.active === 'night' ? n : g.sp.active === 'day' ? !n : n || daylight.k < 0.7);
  }
  private stepGiant(g: Giant, dt: number) {
    const sp = g.sp;
    g.t += dt;
    g.cdThreat -= dt;
    for (const k in g.want) (g.want as Record<string, number>)[k] = 0;
    // a threat: something moving close (not another giant of the fauna)
    if (g.cdThreat <= 0 && g.state !== 'threat' && g.state !== 'display') {
      let th: { x: number; z: number } | null = null;
      this.host.world.near(g.x, g.z, sp.shy * g.scale, (c) => { if (!th && !c.dead && c.mass >= 1 && (Math.hypot(c.vx, c.vz) > 0.3 || c.mind === 'hunt' || c.mind === 'attack')) th = c; });
      if (th) { this.threaten(g, (th as { x: number }).x, (th as { z: number }).z); }
    }
    switch (g.state) {
      case 'rest':
        g.speed = 0;
        g.want.wave = 0.15;
        if (g.t > g.dur) { if (this.awake(g)) this.pickWalk(g); else { g.t = 0; g.dur = rnd(4, 9); } }
        if (this.awake(g) && Math.random() < dt * 0.01 * this.season) this.seekMate(g);
        break;
      case 'walk': {
        const d = Math.hypot(g.tx - g.x, g.tz - g.z);
        this.walkTo(g, sp.speed * g.scale, dt);
        if (d < 0.6 || g.t > g.dur) { g.state = Math.random() < 0.5 ? 'feed' : 'rest'; g.t = 0; g.dur = rnd(3, 9); }
        break;
      }
      case 'feed':
        g.speed = 0;
        g.want.wave = 0.6; g.want.drum = 0.3;
        if (g.t > g.dur) this.pickWalk(g);
        break;
      case 'threat': this.stepThreat(g, dt); break;
      case 'flee': {
        if (g.from) { const a = Math.atan2(g.x - g.from.x, g.z - g.from.z); g.tx = g.x + Math.sin(a) * 4; g.tz = g.z + Math.cos(a) * 4; }
        this.walkTo(g, sp.speed * g.scale * 2.4, dt);
        if (g.t > g.dur) { g.state = 'rest'; g.t = 0; g.dur = rnd(3, 6); }
        break;
      }
      case 'display': this.stepDisplay(g, dt); break;
    }
    g.walk += ((g.speed > 0.02 ? 1 : 0) - g.walk) * Math.min(1, dt * 4);
    // the gait's phase runs with the distance walked (a stride per body length)
    const rec = BUG_MODELS[sp.id];
    const stride = Math.max(0.25, (rec?.length ?? 1) * 0.28) * g.scale;
    g.ph += (g.speed / stride) * TAU * dt * (sp.id === 'lanternpede' ? 1.6 : 1);
    for (const k in g.pose) { const p = g.pose as Record<string, number>, w = g.want as Record<string, number>; p[k] += (w[k] - p[k]) * Math.min(1, dt * 5); }
    // terrain: height, and the body's pitch from the ground under its ends
    const L = (rec?.length ?? 1) * 0.4 * g.scale, fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
    const hf = this.ground(g.x + fx * L, g.z + fz * L), hb = this.ground(g.x - fx * L, g.z - fz * L);
    g.y = (hf + hb) / 2;
    g.pitch = Math.atan2(hb - hf, 2 * L);
    g.glowPulse = Math.max(0, g.glowPulse - dt);
  }
  private pickWalk(g: Giant) {
    const R = this.R();
    for (let k = 0; k < 20; k++) {
      const a = rnd(0, TAU), d = rnd(3, 14), x = clamp(g.homeX + Math.cos(a) * d, 4, R.N - 4), z = clamp(g.homeZ + Math.sin(a) * d, 4, R.N - 4);
      if (R.isSolid(x, z)) continue;
      if (R.isWater(x, z) && g.sp.id !== 'mirecrawler') continue;
      g.tx = x; g.tz = z; g.state = 'walk'; g.t = 0; g.dur = 30;
      return;
    }
    g.state = 'rest'; g.t = 0; g.dur = rnd(3, 6);
  }
  private walkTo(g: Giant, speed: number, dt: number) {
    const want = Math.atan2(g.tx - g.x, g.tz - g.z), d = Math.hypot(g.tx - g.x, g.tz - g.z);
    const turn = angDiff(g.yaw, want);
    g.yaw += clamp(turn, -dt * 1.4, dt * 1.4);
    g.speed = d > 0.3 ? speed * clamp(1 - Math.abs(turn) / 2, 0.2, 1) : 0;
    const nx = g.x + Math.sin(g.yaw) * g.speed * dt, nz = g.z + Math.cos(g.yaw) * g.speed * dt;
    const R = this.R();
    if (!R.isSolid(nx, nz) && (g.sp.id === 'mirecrawler' || !R.isWater(nx, nz)) && nx > 2 && nz > 2 && nx < R.N - 2 && nz < R.N - 2) { g.x = nx; g.z = nz; }
    else { g.tx = g.x + rnd(-6, 6); g.tz = g.z + rnd(-6, 6); }
  }
  /** something came too near: the species' answer (no harm done: it threatens, or it flees) */
  threaten(g: Giant, x: number, z: number) {
    if (g.state === 'threat') return false;
    g.state = 'threat'; g.t = 0; g.dur = g.sp.defend?.act === 'ink' ? 2.2 : 3.2; g.from = { x, z }; g.cdThreat = 10; g.disp = null;
    const v = this.host.audible(g.x, g.z);
    if (g.sp.defend && v > 0.03) play(g.sp.defend.snd, rnd(0.8, 1), v);
    this.log.push(`${g.sp.id} ${g.sp.defend?.act ?? 'flee'}`);
    this.host.emit?.('fauna-bug-threat', { species: g.sp.id, act: g.sp.defend?.act, x: g.x, z: g.z });
    return true;
  }
  private stepThreat(g: Giant, dt: number) {
    const D = g.sp.defend, f = g.from;
    g.speed = 0;
    if (f) { const want = Math.atan2(f.x - g.x, f.z - g.z); g.yaw += clamp(angDiff(g.yaw, want), -dt * 2.5, dt * 2.5); }
    const t = g.t, sc = g.scale;
    switch (D?.act) {
      case 'hiss': // rears on its legs, horn up, elytra half open, hissing; a shove of dust
        g.want.rear = 1; g.want.open = 0.55; g.want.buzz = t > 0.8 && t < 2.2 ? 1 : 0; g.want.strike = Math.max(0, Math.sin(t * 5)) * (t > 1 ? 1 : 0);
        if (t - dt < 1.0 && t >= 1.0) dust(this.host, g.x + Math.sin(g.yaw) * 0.6 * sc, g.z + Math.cos(g.yaw) * 0.6 * sc, 0.6, 18);
        if (t - dt < 0.9 && t >= 0.9) { const v = this.host.audible(g.x, g.z); if (v > 0.03) play('bug-buzz', 0.6, v * 0.8); }
        break;
      case 'sting': { // chelae up and open, the tail cocked and struck forward; a spray of venom at the strike
        g.want.open = 1; g.want.rear = 0.4; g.want.judder = t < 0.8 ? 1 : 0;
        const st = t > 1.1 && t < 1.6 ? 1 : 0;
        g.want.strike = st;
        if (t - dt < 1.25 && t >= 1.25) {
          const tip = this.socketWorld(g, 'tailTip', _p);
          if (tip) jet(this.host, tip.clone(), new THREE.Vector3(Math.sin(g.yaw), 0.25, Math.cos(g.yaw)).normalize(), 5.5, 22, 0xb0d040, 0x6b7d22, { cone: 0.12, size: 1.6 });
          const v = this.host.audible(g.x, g.z); if (v > 0.03) play('ab-spit', 1, v);
        }
        break;
      }
      case 'rear': // the front third lifts, forcipules spread, then it runs
        g.want.rear = 1; g.want.open = 1; g.want.wave = 1;
        if (t > 1.6 && D.flee) { g.state = 'flee'; g.t = 0; g.dur = 4; }
        break;
      case 'ink': // rings flash, papillae up, a cloud of ink from the funnel, then away
        g.want.open = 1; g.glowPulse = 0.3;
        if (t - dt < 0.5 && t >= 0.5) {
          const s = this.socketWorld(g, 'siphon', _p) ?? _p.set(g.x, g.y + 0.3, g.z);
          cloud(this.host, s.x, s.y, s.z, 1.4 * sc, 40, 0x1a1420, 0x362145);
          const v = this.host.audible(g.x, g.z); if (v > 0.03) play('ab-bubble', 0.8, v);
        }
        if (t > 0.9 && D.flee) { g.state = 'flee'; g.t = 0; g.dur = 4.5; }
        break;
      default: g.state = 'flee'; g.t = 0; g.dur = 3;
    }
    if (g.state === 'threat' && t > g.dur) { if (D?.flee) { g.state = 'flee'; g.t = 0; g.dur = 3; } else { g.state = 'rest'; g.t = 0; g.dur = rnd(2, 4); } }
  }
  /** a partner of its species nearby: walk up and court */
  private seekMate(g: Giant) {
    const o = this.giants.find((x) => x !== g && x.sp === g.sp && x.male !== g.male && !x.dead && x.state !== 'threat' && x.state !== 'display' && Math.hypot(x.x - g.x, x.z - g.z) < 30);
    if (o) this.display(g.male ? g : o, g.male ? o : g);
  }
  /** run the species' courtship display (with a partner, or alone for the camera) */
  display(g: Giant, to: Giant | null = null) {
    if (g.state === 'threat') return false;
    g.state = 'display'; g.t = 0; g.disp = { i: 0, t: 0, to, moves: g.sp.display.moves };
    if (to) { to.state = 'rest'; to.t = 0; to.dur = 30; to.yaw = Math.atan2(g.x - to.x, g.z - to.z); }
    this.log.push(`${g.sp.id} display ${g.sp.display.name}`);
    this.host.emit?.('fauna-bug-display', { species: g.sp.id, display: g.sp.display.name, x: g.x, z: g.z });
    return true;
  }
  private stepDisplay(g: Giant, dt: number) {
    const D = g.disp!;
    const mv = D.moves[D.i];
    if (!mv) { this.endDisplay(g); return; }
    D.t += dt;
    g.speed = 0;
    const to = D.to, t = D.t, v = this.host.audible(g.x, g.z);
    if (to) to.yaw += angDiff(to.yaw, Math.atan2(g.x - to.x, g.z - to.z)) * Math.min(1, dt * 3);
    switch (mv.k) {
      case 'approach': {
        if (!to) { D.i++; D.t = 0; break; }
        const L = (BUG_MODELS[g.sp.id]?.length ?? 1) * 0.9;
        const d = Math.hypot(to.x - g.x, to.z - g.z);
        g.tx = to.x; g.tz = to.z;
        if (d > L) this.walkTo(g, g.sp.speed * g.scale, dt);
        else { g.yaw += angDiff(g.yaw, Math.atan2(to.x - g.x, to.z - g.z)) * Math.min(1, dt * 4); if (D.t > 0.6) { D.i++; D.t = 0; } }
        if (D.t > 20) { D.i++; D.t = 0; }
        return;
      }
      case 'flare': g.want.open = 1; g.want.buzz = g.sp.id === 'ironhorn' ? 1 : 0; g.want.rear = 0.5; if (t < dt * 1.5 && v > 0.03 && g.sp.id === 'ironhorn') play('bug-buzz', 0.8, v * 0.8); break;
      case 'flash': g.glowPulse = 0.3; g.want.open = 0.6; g.flashHz = mv.hz; break;
      case 'bow': g.want.rear = Math.max(0, Math.sin((t / (mv.quick ? 0.42 : 1.1)) * Math.PI)); break;
      case 'rattle': g.want.judder = 1; if (Math.floor(t * 4) !== Math.floor((t - dt) * 4) && v > 0.03) play('court-rattle', rnd(1.2, 1.5), v * 0.5); break;
      case 'drum': g.want.drum = 1; if (Math.floor(t / 0.28) !== Math.floor((t - dt) / 0.28) && v > 0.03) play('ab-twig', rnd(1.4, 1.7), v * 0.4); break;
      case 'dance': {
        g.want.wave = 1; g.want.open = 0.5;
        if (mv.style === 'mirror' && to) {
          // the scorpions' promenade: he walks her back and forth, chelae to chelae
          const a = Math.sin(t * 0.9) * 0.35;
          g.x += Math.sin(g.yaw) * a * dt; g.z += Math.cos(g.yaw) * a * dt;
          to.x += Math.sin(g.yaw) * a * dt; to.z += Math.cos(g.yaw) * a * dt;
          g.speed = Math.abs(a); to.walk = Math.abs(a) > 0.1 ? 1 : 0;
        } else if (mv.style === 'circle' || mv.style === 'spin') g.yaw += dt * 1.2;
        break;
      }
      case 'song': if (t < dt * 1.5 && v > 0.03) play(mv.snd, mv.k2 ?? 1, v * 0.7); break;
      case 'gift': break;
    }
    if (D.t >= moveTime(mv)) { D.i++; D.t = 0; }
  }
  private endDisplay(g: Giant) {
    const to = g.disp?.to;
    g.disp = null; g.state = 'rest'; g.t = 0; g.dur = rnd(4, 8);
    if (to) {
      to.state = 'rest'; to.t = 0; to.dur = rnd(2, 5);
      const won = Math.random() > g.sp.display.choosy * 0.8;
      this.host.emit?.('fauna-bug-courted', { species: g.sp.id, won });
      this.log.push(`${g.sp.id} courted: ${won ? 'accepted' : 'refused'}`);
    }
  }
  /** a socket of the giant in the world (after its last draw) */
  socketWorld(g: Giant, name: string, out: THREE.Vector3): THREE.Vector3 | null {
    const rec = BUG_MODELS[g.sp.id], s = rec?.sockets[name], m = g.m;
    if (!s || !m) return null;
    const b = m.bone[s.bone];
    if (!b) return null;
    // the socket's rest point relative to its bone's rest position, carried by the bone
    let bx = 0, by = 0, bz = 0;
    for (let o: THREE.Object3D | null = b; o && (o as THREE.Bone).isBone; o = o.parent) { bx += o.position.x; by += o.position.y; bz += o.position.z; }
    out.set(s.pos[0] - bx, s.pos[1] - by, s.pos[2] - bz);
    b.updateWorldMatrix(true, false);
    return out.applyMatrix4(b.matrixWorld);
  }

  // ---------------------------------------------------------------------------------------------------- giant poses
  private drawGiant(g: Giant, dt: number) {
    const m = g.m!, B = m.bone, P = g.pose, t = this.time;
    for (const k in B) B[k]!.quaternion.identity();
    m.root.position.set(g.x, g.y, g.z);
    m.root.rotation.set(g.pitch, g.yaw, 0, 'YXZ');
    m.root.scale.setScalar(g.scale);
    const amp = g.walk;
    m.flare.value = P.open;
    switch (g.sp.id) {
      case 'ironhorn': this.poseBeetle(g, amp, t); break;
      case 'lanternpede': this.poseCentipede(g, amp, t); break;
      case 'siegetail': this.poseScorpion(g, amp, t); break;
      case 'mirecrawler': this.poseOctopus(g, amp, t); break;
    }
    // displays and threats light the glowing texels (a flash pulse)
    const hz = g.flashHz ?? 2;
    if (g.glowPulse > 0) { m.glowHold = true; m.glow.value = nightGlow() + 0.4 + Math.max(0, Math.sin(t * hz * TAU)) * 1.6; }
    else m.glowHold = false;
    void dt;
  }
  private legs(g: Giant, pairs: number, amp: number, swing: number, lift: number) {
    const B = g.m!.bone;
    for (let i = 0; i < pairs; i++) for (const [sg, nm] of [[1, 'L'], [-1, 'R']] as [number, string][]) {
      const grp = (i + (sg > 0 ? 0 : 1)) % 2;
      const ph = g.ph + grp * Math.PI - i * 0.25;
      const sw = Math.sin(ph) * swing * amp, up = Math.max(0, -Math.cos(ph)) * lift * amp;
      rot(B[`l${i}${nm}a`], 0, sg * sw, sg * up);
      rot(B[`l${i}${nm}b`], 0, 0, -sg * up * 0.6);
    }
  }
  private poseBeetle(g: Giant, amp: number, t: number) {
    const B = g.m!.bone, P = g.pose;
    this.legs(g, 3, amp, 0.32, 0.38);
    // rear: the forelegs straighten and the front lifts; the horn tosses (strike)
    rot(B.thorax, -P.rear * 0.22, 0, Math.sin(t * 40) * 0.01 * P.judder);
    rot(B.head, -P.strike * 0.35 + Math.sin(t * 1.3) * 0.04 * P.wave, Math.sin(t * 0.7) * 0.08 * P.wave, 0);
    for (const [sg, nm] of [[1, 'L'], [-1, 'R']] as [number, string][]) {
      rot(B['l0' + nm + 'a'], 0, 0, -sg * P.rear * 0.25);
      // elytra lift like hatches and swing out; the hind wings unfold (flare morph) and beat
      const o = Math.max(P.open, P.buzz);
      rot(B['ely' + nm], o * 0.45, -sg * o * 0.35, sg * o * 1.0);
      rot(B['hw' + nm], 0, 0, sg * (P.buzz * Math.sin(t * 38) * 0.8 + o * 0.2));
      rot(B['mand' + nm], 0, sg * (Math.max(0, Math.sin(t * 6)) * 0.3 * P.wave + P.open * 0.2), 0);
    }
    g.m!.flare.value = Math.max(P.open, P.buzz);
  }
  private poseCentipede(g: Giant, amp: number, t: number) {
    const B = g.m!.bone, P = g.pose;
    // the legs' metachronal wave runs from the tail forward; the body undulates when it runs
    for (let i = 0; i < 21; i++) {
      for (const [sg, nm] of [[1, 'L'], [-1, 'R']] as [number, string][]) {
        const ph = g.ph + i * 0.55 + (sg > 0 ? 0 : Math.PI); // (retrograde, as scolopendrids walk)
        rot(B[`g${i}${nm}`], 0, sg * Math.sin(ph) * 0.42 * amp, sg * Math.max(0, -Math.cos(ph)) * 0.45 * amp);
      }
      const und = (amp * 0.08 + P.wave * 0.03) * Math.sin(g.ph * 0.5 - i * 0.45);
      rot(B['s' + i], i === 3 ? P.rear * 0.6 : 0, und, 0);
    }
    // rearing: the head and front segments lift (the root is the head; s3 brings the rest back level)
    rot(B.head, -P.rear * 0.6, 0, 0);
    g.m!.root.position.y += P.rear * 0.22 * g.scale;
    for (const [sg, nm] of [[1, 'L'], [-1, 'R']] as [number, string][]) {
      const tap = P.drum * Math.max(0, Math.sin(t * 11 + (sg > 0 ? 0 : 1.6)));
      rot(B['ant' + nm], tap * 0.5 - P.rear * 0.3, sg * (0.12 * Math.sin(t * 1.7 + sg) + 0.1 * P.wave), 0);
      rot(B['fc' + nm], 0, sg * P.open * 0.55, 0);
    }
  }
  private poseScorpion(g: Giant, amp: number, t: number) {
    const B = g.m!.bone, P = g.pose;
    this.legs(g, 4, amp, 0.28, 0.32);
    rot(B.pro, -P.rear * 0.14, 0, Math.sin(t * 34) * 0.025 * P.judder);
    // the tail: cocked further over, then the strike swings the telson forward
    const curl = 0.08 * P.open + 0.32 * P.strike;
    for (let k = 0; k < 5; k++) rot(B['t' + k], curl * (k / 4 + 0.3) + Math.sin(t * 1.1 + k) * 0.03 * P.wave, Math.sin(t * 0.8) * 0.04 * P.wave, 0);
    rot(B.tel, P.strike * 0.5, 0, 0);
    for (const [sg, nm] of [[1, 'L'], [-1, 'R']] as [number, string][]) {
      // chelae raised and spread, the movable finger open
      rot(B[`p${nm}1`], -P.open * 0.35, sg * P.open * 0.25, 0);
      rot(B[`p${nm}2`], 0, -sg * P.open * 0.2 + Math.sin(t * 0.9 + sg) * 0.05 * P.wave, 0);
      rot(B[`p${nm}4`], 0, sg * (P.open * 0.5 + Math.max(0, Math.sin(t * 5)) * 0.2 * P.judder), 0);
    }
  }
  private poseOctopus(g: Giant, amp: number, t: number) {
    const B = g.m!.bone, P = g.pose, arms = g.arms ?? [];
    for (let i = 0; i < 8; i++) {
      const d = arms[i];
      if (!d) continue;
      _ax.set(-d.z, 0, d.x); // the arm's lift axis (cross(dir, up)): a positive turn raises it
      const ph = g.ph + i * 0.8;
      // crawling: each arm reaches and pulls in turn; at rest the tips curl and uncurl; the display raises the front arms
      const reach = Math.sin(ph) * 0.28 * amp, lift = Math.max(0, Math.cos(ph)) * 0.25 * amp;
      const front = d.z > 0.3 ? 1 : 0;
      armRot(B[`a${i}_0`], _ax, lift + P.open * 0.25 * front + P.wave * 0.1 * Math.sin(t + i), reach);
      for (let k = 1; k < 4; k++) armRot(B[`a${i}_${k}`], _ax, Math.sin(t * 1.4 - k * 0.9 + i) * (0.12 + 0.2 * P.wave) + P.open * 0.2 * front * k / 3, Math.sin(t * 0.9 - k + i * 2) * 0.08);
    }
    const br = 1 + Math.sin(t * 1.3) * 0.04 + P.open * 0.08;
    B.mantle?.scale.set(br, br, br);
    rot(B.mantle, Math.sin(t * 0.5) * 0.05 - P.rear * 0.2, Math.sin(t * 0.3) * 0.08, 0);
  }

  // ---------------------------------------------------------------------------------------------------- capture
  /** take a giant (or one bug of a swarm) out of the world as a specimen: its genes for the splice */
  capture(x: Giant | [Swarm, number]): Specimen {
    let sp: BugSpecies, male: boolean;
    if (Array.isArray(x)) {
      const [s, i] = x, b = s.bugs[i];
      sp = s.sp; male = b?.male ?? true;
      if (b) b.dead = true;
      if (s.bugs.every((o) => o.dead)) this.removeSwarm(s);
    } else {
      sp = x.sp; male = x.male; x.dead = true;
      x.m?.root.removeFromParent();
      this.giants = this.giants.filter((o) => o !== x);
    }
    const s = specimenOf('bug', sp.id, sp.name, sp.genes, male);
    this.host.emit?.('fauna-specimen', s);
    return s;
  }
  private removeSwarm(s: Swarm) {
    s.sm?.mesh.removeFromParent(); s.halo?.removeFromParent();
    s.sm?.mesh.geometry.dispose(); s.halo?.geometry.dispose();
    this.swarms = this.swarms.filter((o) => o !== s);
  }
  clear() { for (const s of [...this.swarms]) this.removeSwarm(s); for (const g of this.giants) g.m?.root.removeFromParent(); this.giants = []; }
  dispose() { this.clear(); this.group.removeFromParent(); }
}

const _qr = new THREE.Quaternion();
function rot(b: THREE.Bone | undefined, x: number, y: number, z: number) {
  if (!b) return;
  b.quaternion.multiply(_qr.setFromEuler(_e.set(x, y, z, 'YXZ')));
}
/** an octopus arm bone: a lift about the arm's own axis, then a sweep about the vertical */
function armRot(b: THREE.Bone | undefined, axis: THREE.Vector3, lift: number, sweep: number) {
  if (!b) return;
  b.quaternion.multiply(_qa.setFromAxisAngle(axis, lift));
  b.quaternion.premultiply(_qr.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, sweep));
}
