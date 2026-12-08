// THE SCENE STAGE (src/scenes): a full 3D screen pushed over the paused game and drawn by the game's own pipeline
// (gfx/post.ts: the G-buffer ink, bloom, grade), with an orbit camera that flies between stations, drag-to-orbit,
// wheel-to-dolly, a little camera trauma, and 3D picking with drag handlers. The breeding and implant scenes build on it.
//   const st = new Stage(engine)              st.fly(shot, s) -> Promise        st.onUpdate(fn) -> off
//   st.pickable(obj, { click?, drag?, hover?, tip? })                           st.kick(trauma)
import * as THREE from 'three';
import type { Engine, Screen } from '../app/engine';
import type { Post } from '../gfx/post';
import { resetGrade } from '../gfx/post';
import { Fx } from '../game/fx';
import { ease } from '../ui/kit/juice';

export interface Shot { at: THREE.Vector3; yaw: number; pitch: number; dist: number; fov?: number }
export interface Pick {
  click?: (hit: THREE.Intersection) => void;
  /** a drag that starts on the object: move gets the pointer ray, end gets it once more */
  drag?: { start?: () => void; move: (ray: THREE.Ray) => void; end: (ray: THREE.Ray) => void };
  hover?: (on: boolean) => void;
  cursor?: string;
}
const clampPitch = (p: number) => Math.max(-0.05, Math.min(1.25, p));

export class Stage implements Screen {
  readonly scene = new THREE.Scene(); readonly fxs = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.05, 160);
  readonly fx: Fx;
  /** the orbit now (eased), the station it rests on, and the player's own offsets on top */
  cur: Shot = { at: new THREE.Vector3(), yaw: 0, pitch: 0.3, dist: 8, fov: 38 };
  private from: Shot = { ...this.cur, at: new THREE.Vector3() }; private to: Shot = { ...this.cur, at: new THREE.Vector3() };
  private flyT = 1; private flyDur = 1; private flyDone: (() => void) | null = null;
  private user = { yaw: 0, pitch: 0, dist: 1 }; private userGoal = { yaw: 0, pitch: 0, dist: 1 };
  private trauma = 0; private time = 0;
  private upd = new Set<(dt: number, t: number) => void>(); private disp: (() => void)[] = [];
  private picks = new Map<THREE.Object3D, Pick>(); private hovered: THREE.Object3D | null = null;
  private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2();
  private drag: { pick: Pick | null; x: number; y: number; moved: boolean; orbit: boolean; id: number } | null = null;
  grade = { bloom: 0.55, sat: 1.08, vig: 0.36 };
  closed = false;
  constructor(readonly engine: Engine) {
    this.fx = new Fx(this.fxs, this.scene);
    this.scene.background = new THREE.Color(0x06080a);
    const cv = engine.canvas;
    cv.addEventListener('pointerdown', this.onDown);
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
    cv.addEventListener('wheel', this.onWheel, { passive: false });
    this.onDispose(() => { cv.removeEventListener('pointerdown', this.onDown); removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp); cv.removeEventListener('wheel', this.onWheel); cv.style.cursor = ''; });
  }
  // ------------------------------------------------------------------------------------------------ camera
  /** fly to a station (the player's orbit offsets ease back to zero) */
  fly(s: Shot, dur = 1.2): Promise<void> {
    this.flyDone?.();
    this.from = { ...this.cur, at: this.cur.at.clone() };
    this.to = { ...s, at: s.at.clone(), fov: s.fov ?? this.cur.fov };
    // the shorter way round
    while (this.to.yaw - this.from.yaw > Math.PI) this.to.yaw -= Math.PI * 2;
    while (this.to.yaw - this.from.yaw < -Math.PI) this.to.yaw += Math.PI * 2;
    this.userGoal = { yaw: 0, pitch: 0, dist: 1 };
    if (dur <= 0) { this.flyT = 1; this.cur = { ...this.to, at: this.to.at.clone() }; this.user = { ...this.userGoal }; this.applyCam(); return Promise.resolve(); }
    this.flyT = 0; this.flyDur = dur;
    return new Promise((res) => { this.flyDone = res; });
  }
  /** camera trauma (shake = trauma squared, decays 1.5/s; at most ~1.2 degrees) */
  kick(k: number) { this.trauma = Math.min(1, this.trauma + k); }
  private applyCam() {
    const c = this.cur, u = this.user, yaw = c.yaw + u.yaw, pitch = clampPitch(c.pitch + u.pitch), d = c.dist * u.dist;
    const cam = this.camera;
    cam.position.set(c.at.x + Math.sin(yaw) * Math.cos(pitch) * d, c.at.y + Math.sin(pitch) * d, c.at.z + Math.cos(yaw) * Math.cos(pitch) * d);
    if (cam.position.y < 0.25) cam.position.y = 0.25;
    cam.lookAt(c.at);
    const s = this.trauma * this.trauma;
    if (s > 1e-4) { const t = this.time * 31; cam.rotateZ(Math.sin(t * 1.3) * 0.02 * s); cam.rotateX(Math.sin(t * 1.7 + 1) * 0.012 * s); cam.rotateY(Math.sin(t * 1.1 + 2) * 0.012 * s); }
    const fov = c.fov ?? 38;
    if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  // ------------------------------------------------------------------------------------------------ picking
  pickable(o: THREE.Object3D, p: Pick) { this.picks.set(o, p); return () => { this.picks.delete(o); }; }
  rayAt(x: number, y: number): THREE.Ray {
    const r = this.engine.canvas.getBoundingClientRect();
    this.ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.ray.clone();
  }
  private pickAt(x: number, y: number): { o: THREE.Object3D; p: Pick; hit: THREE.Intersection } | null {
    this.rayAt(x, y);
    const objs = [...this.picks.keys()].filter((o) => o.visible && o.parent);
    const hits = this.ray.intersectObjects(objs, true);
    for (const h of hits) { let o: THREE.Object3D | null = h.object; while (o && !this.picks.has(o)) o = o.parent; if (o) return { o, p: this.picks.get(o)!, hit: h }; }
    return null;
  }
  /** a screen point of a world position (CSS px), or null behind the camera */
  toScreen(p: THREE.Vector3): [number, number] | null {
    const v = p.clone().project(this.camera); if (v.z > 1) return null;
    const r = this.engine.canvas.getBoundingClientRect();
    return [r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height];
  }
  private onDown = (e: PointerEvent) => {
    if (this.closed || e.button > 2) return;
    const h = e.button === 0 ? this.pickAt(e.clientX, e.clientY) : null;
    this.drag = { pick: h?.p ?? null, x: e.clientX, y: e.clientY, moved: false, orbit: !h?.p?.drag, id: e.pointerId };
    if (h?.p.drag) h.p.drag.start?.();
  };
  private onMove = (e: PointerEvent) => {
    if (this.closed) return;
    const d = this.drag;
    if (d) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) > 4) d.moved = true;
      if (!d.moved) return;
      if (d.pick?.drag) { d.pick.drag.move(this.rayAt(e.clientX, e.clientY)); return; }
      if (d.orbit || d.pick) { this.userGoal.yaw -= dx * 0.005; this.userGoal.pitch = Math.max(-0.4, Math.min(0.6, this.userGoal.pitch + dy * 0.004)); d.x = e.clientX; d.y = e.clientY; }
      return;
    }
    if (e.target !== this.engine.canvas) { this.hover(null); return; }
    const h = this.pickAt(e.clientX, e.clientY);
    this.hover(h ? h.o : null);
  };
  private onUp = (e: PointerEvent) => {
    const d = this.drag; this.drag = null;
    if (!d || this.closed) return;
    if (d.pick?.drag && d.moved) { d.pick.drag.end(this.rayAt(e.clientX, e.clientY)); return; }
    if (d.moved) return;
    const h = this.pickAt(e.clientX, e.clientY);
    if (h?.p.click) h.p.click(h.hit);
    else if (h?.p.drag) h.p.drag.end(this.rayAt(e.clientX, e.clientY));
  };
  private onWheel = (e: WheelEvent) => { e.preventDefault(); this.userGoal.dist = Math.max(0.55, Math.min(1.6, this.userGoal.dist * (1 + Math.sign(e.deltaY) * 0.08))); };
  private hover(o: THREE.Object3D | null) {
    if (o === this.hovered) return;
    if (this.hovered) this.picks.get(this.hovered)?.hover?.(false);
    this.hovered = o;
    const p = o ? this.picks.get(o) : null;
    p?.hover?.(true);
    this.engine.canvas.style.cursor = p ? p.cursor ?? (p.drag ? 'grab' : 'pointer') : '';
  }
  // ------------------------------------------------------------------------------------------------ the loop
  onUpdate(fn: (dt: number, t: number) => void) { this.upd.add(fn); return () => { this.upd.delete(fn); }; }
  onDispose(fn: () => void) { this.disp.push(fn); }
  update(dt: number, t: number) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if (this.flyT < 1) {
      this.flyT = Math.min(1, this.flyT + dt / this.flyDur);
      const k = ease.inOutCubic(this.flyT), a = this.from, b = this.to;
      this.cur.at.lerpVectors(a.at, b.at, k);
      this.cur.yaw = a.yaw + (b.yaw - a.yaw) * k; this.cur.pitch = a.pitch + (b.pitch - a.pitch) * k; this.cur.dist = a.dist + (b.dist - a.dist) * k;
      this.cur.fov = (a.fov ?? 38) + ((b.fov ?? 38) - (a.fov ?? 38)) * k;
      if (this.flyT >= 1) { const f = this.flyDone; this.flyDone = null; f?.(); }
    }
    const kk = 1 - Math.exp(-dt * 7);
    this.user.yaw += (this.userGoal.yaw - this.user.yaw) * kk; this.user.pitch += (this.userGoal.pitch - this.user.pitch) * kk; this.user.dist += (this.userGoal.dist - this.user.dist) * kk;
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    this.applyCam();
    for (const f of this.upd) try { f(dt, t); } catch (e) { console.error('scene update', e); }
    this.fx.update(dt, this.engine.h, this.camera.fov);
  }
  render(post: Post, t: number) {
    resetGrade(post.grade);
    post.grade.bloom = this.grade.bloom; post.grade.sat = this.grade.sat; post.grade.vig = this.grade.vig;
    post.render(this.scene, this.camera, this.fxs, t);
  }
  resize(w: number, h: number) { this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix(); }
  dispose() {
    if (this.closed) return; this.closed = true;
    for (const f of this.disp) try { f(); } catch (e) { console.error(e); }
    this.upd.clear(); this.flyDone?.(); this.flyDone = null; this.picks.clear();
    for (const x of this.owned) try { x.dispose(); } catch { /* gone */ }
    this.owned = [];
  }
  /** a geometry / material / texture this scene made (disposed with it; shared model assets are never tracked) */
  own<T extends { dispose(): void }>(x: T): T { this.owned.push(x); return x; }
  private owned: { dispose(): void }[] = [];
}
