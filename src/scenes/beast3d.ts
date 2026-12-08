// A REAL BEAST ON THE SET (src/scenes): the procedural beast (life/anatomy through game/species' model) of a Design,
// skinned and animated by the game's own Animator, standing at a world spot on a floor height. Too large a beast is
// scaled down to fit its cradle. A realistic model still on its way is swapped in when it lands. Eye points for the
// implant glow come from the rig's eye bones.
import * as THREE from 'three';
import type { Design } from '../life/design';
import { Species } from '../game/species';
import { makeInstance, type CreatureFx } from '../life/creatureMesh';
import { Animator, type AnimIn, type AnimState } from '../life/anim';
import { GN_DECL } from '../gfx/gbuf';

// the eye glow: soft additive cards at the eye bones, turned to the camera (no outline, no G-buffer normal)
const GLOW_G = new THREE.PlaneGeometry(1, 1);
const GLOW_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const GLOW_F = GN_DECL + `uniform vec3 uCol; uniform float uK; varying vec2 vUv;
void main(){ float r = length(vUv - 0.5) * 2.0; float a = 1.0 - smoothstep(0.0, 1.0, r); a = a * a * uK;
  gl_FragColor = vec4(uCol * a * (1.0 + 1.4 * step(r, 0.18)), a); gNormal = vec4(0.0); }`;

let nextId = -20000;
const _v = new THREE.Vector3();
export class Beast3D {
  readonly root = new THREE.Group();
  mesh: THREE.SkinnedMesh | null = null; fx: CreatureFx | null = null;
  private an: Animator | null = null; private bones: THREE.Bone[] = [];
  readonly sp: Species | null = null;
  /** world spot, heading, floor height; the size it may take (its longest side), its own scale on top (growth, squash) */
  pos = new THREE.Vector3(); yaw = 0; floor = 0; fit = 1.6;
  grow = 1; squash: [number, number] = [1, 1];
  look = { yaw: 0.3, pitch: 0 }; state: AnimState = 'idle';
  len = 1; height = 1; private base = 1; private waiting = false; private t = 0;
  constructor(readonly design: Design, o: { fit?: number } = {}) {
    this.fit = o.fit ?? this.fit;
    try { this.sp = new Species(nextId--, design, 'veyr', null, 'portrait'); } catch (e) { console.warn('scene beast', e); return; }
    this.build();
  }
  private build() {
    const sp = this.sp; if (!sp) return;
    if (this.mesh) { this.root.remove(this.mesh); (this.mesh.material as THREE.Material).dispose(); }
    let inst;
    try { inst = makeInstance(sp.model); } catch (e) { console.warn('scene beast mesh', e); return; }
    const { mesh, bones, fx } = inst;
    this.mesh = mesh; this.bones = bones; this.fx = fx;
    mesh.castShadow = true; mesh.frustumCulled = false;
    this.an = new Animator(sp.model.rig, bones, mesh);
    this.root.add(mesh);
    // measure it at scale 1 (a few idle frames to settle the pose)
    mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.scale.setScalar(1);
    for (let i = 0; i < 3; i++) this.an.update(0.016, this.inp());
    mesh.updateMatrixWorld(true);
    // the posed box, and the bind-pose box as a floor (a skinned box can come back empty before the bones settle)
    const box = new THREE.Box3().setFromObject(mesh), s = box.getSize(_v);
    const geo = mesh.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
    const gs = geo.boundingBox ? geo.boundingBox.getSize(new THREE.Vector3()) : s;
    const big = Math.max(s.x, s.z, s.y * 0.9, gs.x, gs.z, gs.y * 0.9);
    this.base = big > this.fit ? this.fit / big : 1;
    this.len = Math.max(s.x, s.z) * this.base; this.height = s.y * this.base;
    this.waiting = !!(sp.model as unknown as { live?: Set<unknown> }).live;
    this.sync();
  }
  private inp(): AnimIn { return { speed: this.state === 'move' ? 0.6 : 0, turn: 0, state: this.state, act: 0, lookYaw: this.look.yaw, lookPitch: this.look.pitch, ground: () => this.floor, air: 0 }; }
  private sync() {
    const m = this.mesh; if (!m) return;
    const k = this.base * this.grow;
    m.position.copy(this.pos); m.position.y = this.floor; m.rotation.set(0, this.yaw, 0);
    m.scale.set(k * this.squash[1], k * this.squash[0], k * this.squash[1]);
  }
  update(dt: number) {
    this.t += dt;
    if (this.waiting && this.sp && !(this.sp.model as unknown as { live?: Set<unknown> }).live) { this.waiting = false; this.build(); }
    if (!this.mesh || !this.an) return;
    this.sync();
    this.mesh.updateMatrixWorld(true);
    try { this.an.update(dt, this.inp()); } catch { /* a pose the animator refuses: hold */ }
  }
  /** the eyes' world points (the rig's eye bones), or the head's front if it has none */
  eyes(): THREE.Vector3[] {
    const m = this.mesh, rig = this.sp?.model.rig; if (!m || !rig) return [];
    m.updateMatrixWorld(true);
    const out: THREE.Vector3[] = [];
    for (const e of (rig as unknown as { eyes?: { bone: number; pupil: number }[] }).eyes ?? []) { const b = this.bones[e.pupil] ?? this.bones[e.bone]; if (b) out.push(b.getWorldPosition(new THREE.Vector3())); }
    if (!out.length) { const box = new THREE.Box3().setFromObject(m); out.push(new THREE.Vector3(box.max.x, box.max.y * 0.9, (box.min.z + box.max.z) / 2)); }
    return out;
  }
  private glows: THREE.Mesh[] = []; private glowM: THREE.ShaderMaterial | null = null;
  /** light the eyes (k 0..1; 0 puts them out): a soft card per eye, size metres across, facing cam */
  eyeGlow(cam: THREE.Camera, col: number, k: number, size = 0.3) {
    if (k <= 0.01 && !this.glows.length) return;
    this.glowM ??= new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color() }, uK: { value: 0 } }, vertexShader: GLOW_V, fragmentShader: GLOW_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const E = k > 0.01 ? this.eyes() : [];
    while (this.glows.length < E.length) { const m = new THREE.Mesh(GLOW_G, this.glowM); m.renderOrder = 6; m.frustumCulled = false; this.root.add(m); this.glows.push(m); }
    (this.glowM.uniforms.uCol.value as THREE.Color).set(col); this.glowM.uniforms.uK.value = Math.min(1, k);
    this.glows.forEach((m, i) => {
      const p = E[i]; m.visible = !!p; if (!p) return;
      m.position.copy(p); this.root.worldToLocal(m.position); m.quaternion.copy(cam.quaternion); m.scale.setScalar(size * (0.7 + 0.5 * k));
    });
  }
  /** the beast's world bounds now */
  bounds() { return this.mesh ? new THREE.Box3().setFromObject(this.mesh) : new THREE.Box3(this.pos.clone(), this.pos.clone()); }
  geometry() { return this.sp ? this.sp.model.geo : null; }
  /** the sculpted model (null while the realistic model is still loading: its cut would be the stand-in) */
  model() { const m = this.sp?.model; return m && !(m as unknown as { live?: unknown }).live ? m : null; }
  dispose() { this.glowM?.dispose(); if (this.mesh) { this.root.remove(this.mesh); (this.mesh.material as THREE.Material).dispose(); } this.mesh = null; }
}
