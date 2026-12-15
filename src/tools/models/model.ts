// TOOL MODELS · THE LIVE MODEL. A ToolModel is a THREE.Group (so the UI kit's ModelView, snapshot and fitRoot take it
// as is) that also carries `root` (itself) and `update(dt, state)`: every tool's working parts run off three smoothed
// drives, ACT (spinning up to work, 0..1), CHG (charging, 0..1) and HEAT (a slow follower of act), and the upgrade
// LEVEL (1..3) shows the parts each level adds. `userData.update(dt)` lets the kit's views drive it with no wiring.
import * as THREE from 'three';
import { Kit, type Callout, type Livery, type Lod, smooth, clamp01 } from './kit';
import { cloneGlb, glbInfo, glbReady, loadGlb } from '../../models/glb';

/** V9 4.1 "tools are DIY and weird": the scrap-built Blender heads (tools/blender/models/tool_diy.py) that replace the
 *  code-built look of these tools once their .glb is loaded. The code-built parts stay (hidden) for callouts and
 *  framing; the .glb is fitted onto their bounds and its named part moves with the tool's drives. */
const DIY: Record<string, { node: string; spin?: 'x' | 'y' | 'z'; speed?: number; recoil?: boolean; flex?: boolean }> = {
  drill: { node: 'bit', spin: 'x', speed: 26 }, grab: { node: 'claw', flex: true }, cannon: { node: 'barrel', recoil: true },
  carry: { node: 'spool', spin: 'z', speed: 5 }, lift: { node: 'ring', spin: 'x', speed: 4 },
  scanner: { node: 'turntable', spin: 'y', speed: 1.6 }, sampler: { node: 'carousel', spin: 'x', speed: 1.2 },
  seeder: { node: 'bit', spin: 'x', speed: 18 }, weld: { node: 'torch' },
};

export type ToolMode = 'idle' | 'active' | 'charging';
/** what the model shows: idle, working, charging (charge 0..1 when the caller knows it), and the upgrade level 1..3 */
export interface ToolState { mode?: ToolMode; level?: number; charge?: number | null }
export interface AnimIn {
  t: number; dt: number;
  /** working drive 0..1 (spins up fast, runs down slower) */
  act: number;
  /** charge 0..1 (charging mode builds it, active holds it, idle drains it) */
  chg: number;
  /** a slow follower of act (coils glow, fins tick) */
  heat: number;
  level: number; mode: ToolMode;
}
export type ToolAnim = (a: AnimIn) => void;
export interface ToolSpec {
  id: string; name: string; livery: Livery;
  /** build the parts under root; return the animation */
  build(k: Kit, root: THREE.Group): ToolAnim;
  /** the frozen pose for still renders (icons): act, chg, heat, t */
  pose?: Partial<AnimIn>;
  /** the icon's camera: yaw, pitch, roll (a long tool lies on the diagonal) */
  icon?: { yaw?: number; pitch?: number; roll?: number };
}
export class ToolModel extends THREE.Group {
  readonly toolId: string; readonly lod: Lod; animated: boolean;
  /** named components (for callouts) */
  readonly callouts: Callout[];
  readonly state: { mode: ToolMode; level: number; charge: number | null } = { mode: 'idle', level: 1, charge: null };
  private readonly anim: ToolAnim;
  private readonly gated: { obj: THREE.Object3D; lvl: number }[];
  private readonly a: AnimIn = { t: 0, dt: 0, act: 0, chg: 0, heat: 0, level: 1, mode: 'idle' };
  constructor(spec: ToolSpec, lod: Lod, o: { animated?: boolean; level?: number; state?: ToolState } = {}) {
    super();
    this.toolId = spec.id; this.lod = lod; this.animated = o.animated ?? lod !== 'icon';
    this.name = 'tool:' + spec.id;
    const k = new Kit(lod, spec.livery);
    const body = new THREE.Group(); body.name = 'body'; this.add(body);
    this.anim = spec.build(k, body);
    this.callouts = k.callouts; this.gated = k.gated;
    this.a.t = Math.random() * 10;
    this.setState({ level: o.level ?? 1, ...(o.state ?? {}) });
    // a still pose (and the first frame of a live one)
    const ps = spec.pose ?? {};
    const still = { ...this.a, act: ps.act ?? 0.6, chg: ps.chg ?? 0.5, heat: ps.heat ?? 0.5, t: ps.t ?? 1.37, dt: 1 / 30 };
    if (!this.animated) { this.anim(still); Object.assign(this.a, still); } else { this.anim({ ...this.a, dt: 0 }); }
    this.userData.update = (dt: number) => this.update(dt);
    this.userData.toolModel = true;
    this.userData.iconPose = spec.icon ?? {};
    const diy = DIY[spec.id], gn = 'tool_' + spec.id;
    if (diy && glbInfo(gn)) { if (glbReady(gn)) this.dress(gn); else void loadGlb(gn).then((a) => { if (a) this.dress(gn); }); }
  }
  private diyPart: THREE.Object3D | null = null;
  private diyBase = new THREE.Vector3();
  /** swap the code-built look for the scrap-built .glb, fitted onto the same bounds */
  private dress(gn: string) {
    const g = cloneGlb(gn), body = this.getObjectByName('body'); if (!g || !body || this.getObjectByName('glb:' + gn)) return;
    this.updateMatrixWorld(true);
    const inv = this.matrixWorld.clone().invert(), box = new THREE.Box3().setFromObject(body).applyMatrix4(inv);
    if (box.isEmpty()) return;
    // no turning: every scrap head is built along +x like the code-built tools; scaled so its largest extent matches
    const sz = box.getSize(new THREE.Vector3());
    const holder = new THREE.Group(); holder.name = 'diy';
    holder.add(g); holder.updateMatrixWorld(true);
    const gs = new THREE.Box3().setFromObject(holder).getSize(new THREE.Vector3());
    const k = Math.max(sz.x, sz.y, sz.z) / Math.max(1e-6, gs.x, gs.y, gs.z) || 1;
    holder.scale.setScalar(k); holder.updateMatrixWorld(true);
    const c0 = new THREE.Box3().setFromObject(holder).getCenter(new THREE.Vector3()), c1 = box.getCenter(new THREE.Vector3());
    holder.position.copy(c1.sub(c0));
    body.traverse((n) => { if ((n as THREE.Mesh).isMesh || (n as THREE.Line).isLine || (n as THREE.Points).isPoints || (n as THREE.Sprite).isSprite) n.visible = false; });
    this.add(holder);
    const d = DIY[this.toolId]; this.diyPart = d ? g.getObjectByName(d.node) ?? null : null;
    if (this.diyPart) this.diyBase.copy(this.diyPart.position);
    this.diyTick(this.a);
  }
  private diyTick(a: AnimIn) {
    const p = this.diyPart, d = DIY[this.toolId]; if (!p || !d) return;
    if (d.spin) p.rotation[d.spin] = (a.t * (d.speed ?? 10) * (0.15 + a.act * 0.85)) % (Math.PI * 2);
    if (d.recoil) p.position.x = this.diyBase.x - Math.max(0, Math.sin(a.t * 9)) * 0.06 * a.act;
    if (d.flex) { const q = 1 - 0.14 * a.act - 0.05 * Math.sin(a.t * 3) * a.act; p.scale.set(1, q, q); }
  }
  get root(): THREE.Group { return this; }
  setState(s: ToolState | ToolMode | number) {
    const st = typeof s === 'string' ? { mode: s } : typeof s === 'number' ? { level: s } : s;
    if (st.mode) this.state.mode = st.mode;
    if (st.charge !== undefined) this.state.charge = st.charge;
    if (st.level !== undefined) {
      const l = Math.max(1, Math.min(3, Math.round(st.level) || 1));
      if (l !== this.state.level || !this.levelSet) { this.state.level = l; this.levelSet = true; for (const g of this.gated) g.obj.visible = l >= g.lvl; }
    }
    return this;
  }
  private levelSet = false;
  /** advance the working parts (dt in seconds); state is optional (a mode, a level, or both) */
  update(dt: number, state?: ToolState | ToolMode | number) {
    if (state !== undefined) this.setState(state);
    if (!this.animated) return;
    dt = Math.min(0.1, Math.max(0, dt));
    const a = this.a, s = this.state;
    a.t += dt; a.dt = dt; a.mode = s.mode; a.level = s.level;
    a.act = smooth(a.act, s.mode === 'active' ? 1 : 0, dt, 3.2, 1.1);
    const cg = s.charge != null ? clamp01(s.charge) : s.mode === 'charging' ? 1 : s.mode === 'active' ? Math.max(a.chg, 0.7) : 0;
    a.chg = smooth(a.chg, cg, dt, s.mode === 'charging' && s.charge == null ? 0.9 : 6, 0.8);
    a.heat = smooth(a.heat, Math.max(a.act, a.chg * 0.4), dt, 0.55, 0.22);
    this.anim(a);
    this.diyTick(a);
  }
}
