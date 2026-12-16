// THE COLONY: the landed pod as the player (V9: Unit 07 is the pod's AI; it acts through its arms and drones). It owns
// the pod and what is bolted to it (arms on the hardpoints, drones on the pad, structures around it), the salvage of
// the wreck and the hand-mining (salvage.ts), the pod fabricator's hand recipes (fabricator.ts), the vitals and their
// failure, the tool wheel's slots, the alerts, time control and the control modes:
//   rts     the free RTS camera over the colony; click to select, right-click to order
//   arm     an arm under direct control: its tip follows the pointer inside its reach, the left button works its tool
//   drone   a drone steered directly: WASD relative to the camera, the pointer aims, the left button works its tool
//   cannon  the gunner's seat (colony/cannon.ts): the barrel view, the pointer aims, the left button fires
//   place   a structure or attachment being placed
// Orders and control work while the game is paused. game.colony is this object; the API is listed in V6.md.
// V9 (nothing from nothing): the pod lands with an empty hold and no crew. Its stock is what the claw strips off the
// wreck (12 iron plate, 8 copper wire, 1 burner engine), breaks off seams and rocks, and the fabricator makes of it.
import * as THREE from 'three';
import type { Game } from '../game/game';
import { buildPod, POD_R, HP_ANG, type PodModel } from './podModel';
import { Arm, ARM_DEF, TOUCH_Y, type ArmKind } from './arms';
import { Drone, type DroneKind } from './drones';
import { Structure, FIELD_R, type StructKind } from './structures';
import type { Teammate, Job } from './teammates';
import { Vitals, type VitalId, type Level } from './vitals';
import { ToolSlots, TOOLS, type ToolId } from './tools';
import { CATALOG, type CatId } from './catalog';
import { Salvage } from './salvage';
import { Fabricator } from './fabricator';
import { FabPanel } from './fabPanel';
import { crashDebris, wreckIn, type Skid } from '../models/debris';
import { crashSkidOf } from '../game/podCore';
import { CannonView } from './cannon';
import { FailScreen, type FailReason } from './failScreen';
import { GOLEM_REF, type Creature } from '../game/creature';
import { ITEMS, type ItemId } from '../factory/items';
import { seedOfArch } from '../inv/storage';
import { daylight } from '../game/daylight';
import { sfx } from '../audio/audio';
import { floatText } from '../ui/floatText';
import { vfx2d } from '../game/vfx2d';
import { clamp } from '../core/rand';
import { gbuf } from '../gfx/gbuf';
import { Kit, std } from './kit';
import type { Sites, Order } from '../logistics/sites';

export type { FailReason };
export type Sel = { kind: 'pod' } | { kind: 'arm'; ref: Arm } | { kind: 'drone'; ref: Drone } | { kind: 'crew'; ref: Teammate } | { kind: 'struct'; ref: Structure } | { kind: 'creature'; ref: Creature };
export type Ctl =
  | { k: 'rts' }
  | { k: 'arm'; arm: Arm; tool: ToolId; slot: number }
  | { k: 'drone'; drone: Drone; tool: ToolId | null; slot: number }
  | { k: 'cannon'; arm: Arm; slot: number }
  | { k: 'place'; id: CatId; hp?: number };
export type AlertLevel = 'info' | 'good' | 'warn' | 'bad' | 'crit';
export interface Alert { id: number; text: string; level: AlertLevel; t: number; real: number; at?: THREE.Vector3; key?: string; n: number }

/** the colony's stores: a thin adapter over the factory's central stores (the inventory agent's containers later) */
export class Stock {
  constructor(readonly g: Game) {}
  count(id: string) { return ITEMS[id] ? this.g.factory?.count(id) ?? 0 : 0; }
  /** '' when the colony can pay, else what is missing */
  lack(cost: Record<string, number>) {
    for (const [id, n] of Object.entries(cost)) { if (!ITEMS[id]) continue; if (this.count(id) < n) return `Needs ${n - Math.floor(this.count(id))} more ${ITEMS[id].name}`; }
    return '';
  }
  pay(cost: Record<string, number>) { if (this.lack(cost)) return false; for (const [id, n] of Object.entries(cost)) if (ITEMS[id]) this.g.factory.take(id, n); return true; }
  put(id: string, n: number, x?: number, z?: number) { if (!ITEMS[id] || !this.g.factory) return 0; return this.g.factory.add(id, n, x, z); }
}

/** the pod itself: position, heading, hit points (synced with the core building) */
export class PodBase {
  x: number; z: number; y: number; yaw: number;
  hp = 2400; maxHp = 2400; braced = false;
  readonly model: PodModel; readonly flag = { value: 1 };
  constructor(readonly colony: Colony, x: number, z: number, yaw: number) {
    const g = colony.g;
    this.x = x; this.z = z; this.y = g.region.heightAt(x, z); this.yaw = yaw;
    this.model = buildPod();
    this.model.root.userData.flag = this.flag;
    this.model.root.position.set(x, this.y, z); this.model.root.rotation.y = yaw;
    this.model.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial) gbuf(m, this.flag); });
    g.world.scene.add(this.model.root);
    this.model.root.userData.sel = { kind: 'pod' };
  }
  /** a pod-local point to world */
  toWorld(p: THREE.Vector3, out = new THREE.Vector3()) { return out.copy(p).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).add(new THREE.Vector3(this.x, this.y, this.z)); }
  get door() { return this.toWorld(this.model.rampFoot); }
  damage(n: number) {
    if (this.colony.failed) return;
    this.hp = Math.max(0, this.hp - n * (this.braced ? 0.62 : 1));
    if (n > 4) this.colony.alert('POD HULL HIT', 'bad', new THREE.Vector3(this.x, this.y + 3, this.z), 'pod-hit');
  }
  repair(n: number) { this.hp = Math.min(this.maxHp, this.hp + n); }
}

/** what other systems target as "the player" (factions, predators): the pod, standing still */
class PodTarget {
  constructor(readonly c: Colony) {}
  get x() { return this.c.pod.x; } get z() { return this.c.pod.z; } get y() { return this.c.pod.y; }
  get alive() { return this.c.pod.hp > 0 && !this.c.failed; }
  started = true; radius = POD_R; mass = 40000; invuln = 0;
  /** the first calm (research/index.ts): the wild keeps off the pod (game/ai.ts golemMind) */
  calm = false;
  hurt(n: number) { this.c.pod.damage(n); }
  headPos() { return new THREE.Vector3(this.c.pod.x, this.c.pod.y + 5, this.c.pod.z); }
}

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _ray = new THREE.Raycaster();
interface Thrown { c: Creature; vx: number; vy: number; vz: number; h: number }
interface Lifted { c: Creature; h: number; by: object }

/** how high over the ground a steered arm puts its tool's WORKING POINT (arms.ts: the claw's fingertips, the bit's
 *  point, the nozzle; the projector's and the grabber's wrist): the claw closes on the ground and hovers half a metre
 *  over it, the bit bites a hand into the ground, the torch works at a machine's flank, the lift field sits high */
function armWorkY(tool: ToolId, working: boolean) {
  switch (tool) {
    case 'claw': return working ? TOUCH_Y - 0.04 : 0.55;
    case 'drill': return working ? -0.1 : 0.35;
    case 'weld': return 0.45;
    case 'lift': return 3.2;
    default: return 0.7;
  }
}

export class Colony {
  readonly pod: PodBase;
  readonly arms: Arm[] = [];
  readonly drones: Drone[] = [];
  readonly structures: Structure[] = [];
  readonly teammates: Teammate[] = [];
  readonly vitals: Vitals;
  readonly slots: ToolSlots;
  readonly stock: Stock;
  readonly cannon: CannonView;
  /** the wreck's salvage and the claw's hand-mining (salvage.ts) */
  readonly salvage: Salvage;
  /** the pod fabricator: the hand recipes at 3x machine time (fabricator.ts) and its panel */
  readonly fab: Fabricator;
  readonly fabPanel: FabPanel;
  sel: Sel | null = null;
  ctl: Ctl = { k: 'rts' };
  readonly alerts: Alert[] = [];
  /** crew lost so far (morale) */
  losses = 0;
  failed: FailReason | null = null;
  /** under player control (false during the landing cinematic) */
  ready = false;
  /** the colony keeps time: sols since landing */
  sol = 1; private solT = 0;
  /** V9: there is no ship to link to; always false (kept for the HUD's pause bar) */
  readonly linkOpen = false;
  private alertSeq = 0;
  private thrown: Thrown[] = []; private lifted: Lifted[] = [];
  /** arms and drones being fitted: each waits on its order (logistics/sites.ts) for the parts, then the fitting time */
  private fitting: { id: CatId; t: number; total: number; ref: Arm | Drone | null; order: Order | null }[] = [];
  private ghost: THREE.Group | null = null; private ghostId: CatId | null = null;
  private hoverT = 0; hover: Sel | null = null;
  private lmb = false; private useCd = 0;
  readonly target = { x: 0, z: 0, y: 0, ok: false };
  private padsUsed = new Set<number>();
  private saveT = 30;
  readonly fail$: FailScreen;
  private podTarget: PodTarget;
  private keysDown = new Set<string>();
  /** steered drone camera: zoom kept separately */
  /** plants the seeder set (flora instances growing in) */
  private seedlings: { i: number; t: number }[] = [];

  constructor(readonly g: Game, o: { yaw?: number; restore?: unknown } = {}) {
    const core = g.veyr.core!, L = { x: core.x, z: core.z };
    // the core building keeps its role (hit shape, vision, HQ) but the drop pod model is replaced by the colony pod
    const old = core.mesh.userData.podGroup as THREE.Object3D | undefined; if (old) old.visible = false;
    // the pod turns its first hardpoint toward the wreck strewn back along its skid (the claw reaches the near pieces)
    const rs = o.restore as { yaw?: number; wreck?: { skid?: Skid } } | undefined, sk = crashSkidOf(g) ?? rs?.wreck?.skid ?? null;
    const yaw = o.yaw ?? (typeof rs?.yaw === 'number' ? rs.yaw : sk ? Math.atan2(-sk.dirX, -sk.dirZ) - HP_ANG[0] : Math.PI / 4);
    this.pod = new PodBase(this, L.x, L.z, yaw);
    this.vitals = new Vitals(this);
    this.slots = new ToolSlots(this);
    this.stock = new Stock(g);
    this.cannon = new CannonView(this);
    this.fail$ = new FailScreen(this);
    this.salvage = new Salvage(this);
    this.fab = new Fabricator(this);
    this.fabPanel = new FabPanel(this);
    this.podTarget = new PodTarget(this);
    GOLEM_REF.g = this.podTarget as never;
    // what came down with the pod: the manipulator on hardpoint 01 (its claw) and the carrier drone in its cradle on
    // the pad (its winch fetches what the claw cannot reach). No crew, an empty hold (V9 2.1, 2.6).
    this.addArm('manipulator', 0);
    if (o.restore) this.restore(o.restore);
    else this.addDrone('carrier');
    // keep held keys for drone steering (the Input class tracks them too, but colony keys must not leak into the camera)
    addEventListener('keyup', this.onKeyUp);
    (window as unknown as { __colony?: Colony }).__colony = this;
  }
  private onKeyUp = (e: KeyboardEvent) => { this.keysDown.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); };

  // ------------------------------------------------------------------ building things
  addArm(kind: ArmKind, hpIndex?: number) {
    const used = new Set(this.arms.map((a) => a.hpt.i));
    const free = this.pod.model.hardpoints.filter((h) => !used.has(h.i));
    const hp = hpIndex !== undefined ? this.pod.model.hardpoints[hpIndex] : free[0];
    if (!hp || used.has(hp.i)) return null;
    const a = new Arm(this, kind, hp);
    a.root.traverse((o) => { o.userData.sel = o.userData.sel ?? undefined; });
    a.root.userData.sel = { kind: 'arm', ref: a };
    this.arms.push(a);
    return a;
  }
  addDrone(kind: DroneKind) {
    let pad = 0; while (this.padsUsed.has(pad)) pad++;
    this.padsUsed.add(pad);
    const d = new Drone(this, kind, pad); this.drones.push(d); return d;
  }
  addStructure(kind: StructKind, x: number, z: number, prebuilt = false) { const s = new Structure(this, kind, x, z, prebuilt); this.structures.push(s); return s; }
  /** where drone pad n is (the landing deck behind the pod) */
  padPos(n: number, out = new THREE.Vector3()) {
    const a = this.pod.yaw + Math.PI + (n - 1) * 0.55, r = POD_R + 2.2 + Math.floor(n / 3) * 1.6;
    out.set(this.pod.x + Math.sin(a) * r, 0, this.pod.z + Math.cos(a) * r);
    out.y = this.g.world.surfaceY(clamp(out.x, 0, this.g.region.N - 0.01), clamp(out.z, 0, this.g.region.N - 0.01));
    return out;
  }
  /** '' when an entry can be built now, else why not */
  canBuild(id: CatId): string {
    const e = CATALOG[id];
    // the progression agent's gates: research first, then the Upgrader for anything bolted onto the pod
    const g = this.g as unknown as { research?: { requirementOf?(id: string): string | null }; upgrades?: { upgraderReady?(): boolean } };
    const req = g.research?.requirementOf?.(id); if (req) return req;
    if ((e.kind === 'arm' || e.kind === 'drone' || e.kind === 'limb') && g.upgrades && g.upgrades.upgraderReady && !g.upgrades.upgraderReady()) return 'BUILD AN UPGRADER';
    // an arm on order is already mounted (dead until fitted), so it holds its hardpoint
    if (e.kind === 'arm' && this.arms.length >= this.pod.model.hardpoints.length) return 'Every hardpoint is taken';
    if (e.kind === 'drone' && this.drones.length >= 6) return 'The pad holds six drones';
    if (id === 'limb_brace' && this.pod.braced) return 'Already braced';
    if (id === 'limb_mast' && this.boom) return 'Already fitted';
    if (this.fitting.some((f) => f.id === id && (id === 'limb_brace' || id === 'limb_mast'))) return 'Already on order';
    if (!this.sites) return 'The construction crane is offline';
    return this.lackOf(e.cost);
  }
  /** construction (logistics/sites.ts): every arm, drone, limb and structure is an order whose parts come out of the
   *  stores one load at a time, and only then is fitted or raised over its time. Nothing is made from nothing (V9 2.6) */
  private get sites(): Sites | null { return (this.g.factory as unknown as { sites?: Sites } | undefined)?.sites ?? null; }
  /** the real items of a bill */
  private billOf(cost: Record<string, number>) { const o: Record<string, number> = {}; for (const [id, n] of Object.entries(cost)) if (ITEMS[id] && n > 0) o[id] = n; return o; }
  /** '' when the stores cover a bill after what other orders and sites have earmarked, else what is missing */
  private lackOf(cost: Record<string, number>) { return this.sites?.costLack(this.billOf(cost)) ?? ''; }
  /** lay the order for an entry (null when the stores cannot cover it) */
  private orderFor(id: CatId, x: number, z: number, onDone: () => void, onCancel?: () => void, resume?: { got: Order['got']; work: number }): Order | null {
    const e = CATALOG[id], S = this.sites; if (!S) return null;
    return S.order({ name: e.name, x, z, need: this.billOf(e.cost), work: e.time, got: resume?.got, done: resume?.work, onDone, onCancel,
      onBuild: () => this.alert(`${e.name}: parts in, ${e.kind === 'structure' ? 'raising' : 'fitting'} (${e.time} s)`, 'info') });
  }
  /** an arm, drone or limb onto the pod: the part is mounted dead (hp 1) and comes alive when its order completes */
  private startFit(id: CatId, resume?: { got: Order['got']; work: number }): boolean {
    const e = CATALOG[id];
    let ref: Arm | Drone | null = null;
    if (e.kind === 'arm') { ref = this.addArm(e.arm!); if (!ref) return false; (ref as Arm).hp = 1; }
    else if (e.kind === 'drone') { ref = this.addDrone(e.drone!); (ref as Drone).hp = 1; }
    const fit = { id, t: 0, total: e.time, ref, order: null as Order | null };
    const p = this.pod.door;
    fit.order = this.orderFor(id, p.x, p.z, () => { const i = this.fitting.indexOf(fit); if (i >= 0) this.fitting.splice(i, 1); this.finishFit(fit); }, undefined, resume);
    if (!fit.order) { this.unmount(ref); return false; }
    this.fitting.push(fit);
    return true;
  }
  /** take a part that never came alive back off (an order that could not be laid) */
  private unmount(ref: Arm | Drone | null) {
    if (!ref) return;
    if (ref instanceof Arm) { ref.dispose(); this.arms.splice(this.arms.indexOf(ref), 1); }
    else { ref.dispose(); this.drones.splice(this.drones.indexOf(ref), 1); this.padsUsed.delete(ref.pad); }
  }
  /** build an entry: arms on a free hardpoint, drones on the pad, limbs on the pod; structures go to placement */
  build(id: CatId, at?: { x: number; z: number }): string {
    const why = this.canBuild(id); if (why) { sfx('deny'); return why; }
    const e = CATALOG[id];
    if (e.kind === 'structure') {
      if (!at) { this.setCtl({ k: 'place', id }); return ''; }
      const pw = this.placeWhy(at.x, at.z); if (pw) { sfx('deny'); return pw; }
      const s = this.addStructure(e.struct!, at.x, at.z);
      s.order = this.orderFor(id, at.x, at.z, () => { s.order = null; s.progress = 1; });
      if (!s.order) { s.dispose(); this.structures.splice(this.structures.indexOf(s), 1); sfx('deny'); return this.lackOf(e.cost) || 'Cannot lay the site'; }
      this.alert(`${s.name}: site laid, parts on the way`, 'info', new THREE.Vector3(at.x, s.y + 2, at.z));
      sfx('build'); this.g.emit('placed-structure', { kind: s.kind, x: at.x, z: at.z });
      return '';
    }
    if (!this.startFit(id)) { sfx('deny'); return this.lackOf(e.cost) || 'No free mount'; }
    this.alert(`${e.name}: on order, parts on the way, then fitting (${e.time} s)`, 'info');
    sfx('build');
    return '';
  }
  /** fitting progress of an arm or drone (1 = done), for the HUD */
  fitOf(ref: unknown) { const f = this.fitting.find((x) => x.ref === ref); return f ? Math.min(0.999, f.t / f.total) : 1; }
  get fits() { return this.fitting; }
  private boom: THREE.Object3D | null = null;
  private finishFit(f: { id: CatId; ref: Arm | Drone | null; order?: Order | null }) {
    const e = CATALOG[f.id];
    if (f.ref) { f.ref.hp = f.ref.maxHp; }
    if (f.id === 'limb_brace') { this.pod.braced = true; this.pod.maxHp = 2400 * 1.6; this.pod.hp += 2400 * 0.6; this.addBrace(); }
    if (f.id === 'limb_mast') this.addBoom();
    this.alert(`${e.name} ready`, 'good');
    this.g.emit('built-attachment', { kind: f.id });
    sfx('done', 1, 0.7);
  }
  private addBrace() {
    const k = new Kit(), m = std(0x59604a, { rough: 0.55, metal: 0.35 }), st = std(0x9a9d9e, { rough: 0.3, metal: 0.8 });
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, cx = Math.sin(a), cz = Math.cos(a); k.rod([cx * 2.5, 2.2, cz * 2.5], [cx * 4.2, 0.1, cz * 4.2], 0.11, m, 8); k.box(0.7, 0.12, 0.7, st, { p: [cx * 4.2, 0.06, cz * 4.2] }); k.box(1.4, 1.1, 0.12, m, { p: [cx * 2.78, 1.95, cz * 2.78], r: [0, a, 0] }); }
    const g = k.build('brace'); this.pod.model.root.add(g);
  }
  private addBoom() {
    const k = new Kit(), w = std(0xdcd9cf, { rough: 0.5 }), d = std(0x2b2f33, { rough: 0.5, metal: 0.5 });
    k.cyl(0.08, 0.1, 2.6, w, { p: [1.1, 6.6, 0.4] }, 8); k.box(0.7, 0.2, 0.2, d, { p: [1.1, 7.9, 0.4] }); k.sph(0.16, d, { p: [1.1, 8.1, 0.4] }, 10, 8);
    this.boom = k.build('boom'); this.pod.model.root.add(this.boom);
  }
  /** why a structure cannot stand at (x, z) ('' = it can) */
  placeWhy(x: number, z: number) {
    const R = this.g.region;
    if (x < 3 || z < 3 || x > R.N - 3 || z > R.N - 3) return 'Off the map';
    if (R.isWater(x, z)) return 'Not on water';
    if (Math.hypot(x - this.pod.x, z - this.pod.z) < POD_R + 3.2) return 'Too close to the pod';
    for (const s of this.structures) if (Math.hypot(s.x - x, s.z - z) < s.radius + 1.6) return 'Too close to another structure';
    if (this.signalAt(x, z) < 0.99) return 'Out of control range: build a relay mast';
    const h0 = R.heightAt(x, z); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(R.heightAt(x + dx, z + dz) - h0) > 1.3) return 'Too steep';
    return '';
  }
  // ------------------------------------------------------------------ signal, lamps, light
  /** the control signal at (x, z): 1 inside the pod's or a relay's range, fading to 0 four metres past it */
  signalAt(x: number, z: number) {
    const podR = this.boom ? 34 : 26;
    let best = podR - Math.hypot(x - this.pod.x, z - this.pod.z);
    const relays = this.structures.filter((s) => s.kind === 'relay' && s.done && s.hp > 0);
    const on = new Set<Structure>(); let grew = true;
    while (grew) { grew = false; for (const r of relays) { if (on.has(r)) continue; const reach = Math.hypot(r.x - this.pod.x, r.z - this.pod.z) < podR || [...on].some((o) => Math.hypot(o.x - r.x, o.z - r.z) < 30); if (reach) { on.add(r); grew = true; } } }
    for (const r of on) best = Math.max(best, 30 - Math.hypot(x - r.x, z - r.z));
    return clamp(1 + best / 4, 0, 1);
  }
  get controlRadius() { return this.boom ? 34 : 26; }
  /** a working claw arm can put its fingertips at world point (x, y, z) (colony/arms.ts canTouch: the real IK) */
  clawTouches(x: number, y: number, z: number) { return this.arms.some((a) => a.kind === 'manipulator' && a.hp > 0 && a.canTouch(x, y, z)); }
  lamps() { return this.structures.filter((s) => s.kind === 'lamp' && s.done).length; }
  daylight() { return clamp((daylight.k - 0.16) / 0.84, 0, 1); }
  /** veyr workers in the field (the creature agent's cyborg workers are veyr creatures) */
  workers() { return this.g.world.creatures.filter((c) => c.faction === 'veyr' && !c.dead); }

  // ------------------------------------------------------------------ alerts
  alert(text: string, level: AlertLevel = 'info', at?: THREE.Vector3, key?: string) {
    const now = this.g.world.time;
    if (key) { const a = this.alerts.find((x) => x.key === key && now - x.t < 20); if (a) { a.n++; a.t = now; a.real = performance.now(); return a; } }
    const a: Alert = { id: ++this.alertSeq, text, level, t: now, real: performance.now(), at: at?.clone(), key, n: 1 };
    this.alerts.unshift(a); if (this.alerts.length > 40) this.alerts.pop();
    if (level === 'crit') sfx('spawn-alarm', 1, 0.6); else if (level === 'bad') sfx('deny', 0.8, 0.5);
    this.g.emit('colony-alert', a);
    return a;
  }
  vitalAlarm(k: VitalId, level: Level) {
    // V9: no crew aboard: FOOD and HEALTH are the herd's (colony/vitals.ts), never a crew's meals or fitness
    const crew = this.vitals.eaters;
    const NAME: Record<VitalId, string> = { power: 'POWER', oxygen: 'OXYGEN', food: crew ? 'FOOD' : 'HERD FODDER', integrity: 'POD INTEGRITY', health: crew ? 'CREW HEALTH' : 'HERD HEALTH', morale: 'MORALE' };
    this.alert(`${NAME[k]} ${level === 'crit' ? 'CRITICAL' : 'LOW'}`, level === 'crit' ? 'crit' : 'warn', undefined, 'vital-' + k);
    this.g.emit('alarm', { vital: k, level });
  }

  // ------------------------------------------------------------------ control
  setCtl(c: Ctl) {
    const prev = this.ctl;
    if (prev.k === 'arm') { prev.arm.controlled = false; prev.arm.working = false; prev.arm.target = null; }
    if (prev.k === 'drone') { const d = prev.drone; d.steering = false; d.working = false; if (d.winch) { d.winch.by = null; d.winch = null; } d.order = d.cargo || d.load || d.limping ? { k: 'return' } : d.docked ? null : { k: 'move', x: d.x, z: d.z }; this.g.cam.followFn(null); }
    if (prev.k === 'cannon') { this.cannon.exit(); prev.arm.controlled = false; prev.arm.target = null; }
    if (prev.k === 'place' && this.ghost) { this.ghost.removeFromParent(); this.ghost = null; this.ghostId = null; }
    this.ctl = c;
    this.slots.active = 'slot' in c ? c.slot : -1;
    if (c.k === 'arm') { this.salvage.cancel(c.arm); c.arm.controlled = true; this.sel = { kind: 'arm', ref: c.arm }; }
    if (c.k === 'drone') { if (c.drone.order?.k === 'salvage' || c.drone.order?.k === 'mine' || c.drone.resume) this.salvage.cancel(c.drone); c.drone.steering = true; c.drone.order = null; this.sel = { kind: 'drone', ref: c.drone }; this.g.cam.followFn(() => _v2.set(c.drone.x, 0, c.drone.z)); this.g.cam.distGoal = Math.min(this.g.cam.distGoal, 16); }
    if (c.k === 'cannon') { this.salvage.cancel(c.arm); c.arm.controlled = true; this.sel = { kind: 'arm', ref: c.arm }; this.cannon.enter(c.arm); }
    document.body.classList.toggle('c-target', c.k === 'arm' || c.k === 'drone' || c.k === 'place');
    this.g.emit('colony-control', { k: c.k });
  }
  /** back to the free camera (a message on the HUD says why, if given) */
  release(msg?: string) { if (this.ctl.k !== 'rts') { this.setCtl({ k: 'rts' }); if (msg) this.alert(msg, 'warn'); } }
  /** the camera is not the player's to move (a steered drone, the gunner's seat, a cutscene) */
  get camLocked() { return this.ctl.k === 'drone' || this.ctl.k === 'cannon' || this.fail$.on; }
  /** take direct control of a unit by id ('arm:3', 'drone:2', 'struct:5'), running tool t from wheel slot `slot` */
  control(unit: string, tool: ToolId | null = null, slot = -1): string {
    const [kind, sid] = unit.split(':'), id = Number(sid);
    if (kind === 'arm') {
      const a = this.arms.find((x) => x.id === id); if (!a) return 'No such arm';
      if (this.fitOf(a) < 1) return `${a.name} is still being fitted`;
      if (a.hp <= 0) return `${a.name} is knocked out: weld it first`;
      if (a.kind === 'cannon') { this.setCtl({ k: 'cannon', arm: a, slot }); return ''; }
      const t = tool && TOOLS[tool].arms.includes(a.kind) ? tool : this.defaultTool(a);
      this.setCtl({ k: 'arm', arm: a, tool: t, slot });
      sfx('open', 1.2, 0.5);
      return '';
    }
    if (kind === 'drone') {
      const d = this.drones.find((x) => x.id === id); if (!d) return 'No such drone';
      if (this.fitOf(d) < 1) return `${d.name} is still being assembled`;
      if (d.battery < 5) return `${d.name}: battery flat`;
      const t = tool && TOOLS[tool].drones.includes(d.kind) ? tool : (d.kind === 'scout' ? 'scanner' : d.kind === 'carrier' ? 'carry' : 'weld');
      this.setCtl({ k: 'drone', drone: d, tool: t, slot });
      sfx('open', 1.4, 0.5);
      return '';
    }
    if (kind === 'struct') {
      const s = this.structures.find((x) => x.id === id); if (!s) return 'No such structure';
      this.sel = { kind: 'struct', ref: s };
      if (s.kind === 'gravpole') { s.mode = s.mode === 'lift' ? 'push' : s.mode === 'push' ? 'pull' : s.mode === 'pull' ? 'off' : 'lift'; this.alert(`${s.name}: ${s.mode.toUpperCase()}`, 'info'); }
      if (s.kind === 'sensor') this.scanArea(s.x, s.z, 18, s);
      return '';
    }
    return 'Unknown unit';
  }
  defaultTool(a: Arm): ToolId { return a.kind === 'manipulator' ? 'claw' : a.kind === 'grabber' ? 'grab' : a.kind === 'drill' ? 'drill' : a.kind === 'welder' ? 'weld' : a.kind === 'gravity' ? 'lift' : 'cannon'; }
  /** the wheel: use slot i (take control of its unit with its tool) */
  useSlot(i: number): string {
    const s = this.slots.slots[i];
    if (!s) return 'No such slot';
    if (s.level <= 0) return 'Slot locked: upgrade it with the Upgrader';
    if (!s.tool) return 'Empty slot: assign a tool';
    if (this.slots.active === i && this.ctl.k !== 'rts') { this.release(); return ''; }
    const u = this.slots.unitOf(i);
    if (!u) return `No unit can run the ${TOOLS[s.tool].name}: build one`;
    const ref = this.unitById(u);
    if (ref && 'level' in ref) (ref as { level: number }).level = s.level;
    return this.control(u, s.tool, i);
  }
  unitById(u: string): Arm | Drone | Structure | null {
    const [k, sid] = u.split(':'), id = Number(sid);
    return k === 'arm' ? this.arms.find((x) => x.id === id) ?? null : k === 'drone' ? this.drones.find((x) => x.id === id) ?? null : k === 'struct' ? this.structures.find((x) => x.id === id) ?? null : null;
  }

  // ------------------------------------------------------------------ input (game.ts routes canvas events here first)
  /** true when the colony took the event */
  pointerDown(e: PointerEvent): boolean {
    if (!this.ready || this.fail$.on) return !!this.fail$.on;
    const c = this.ctl;
    if (c.k === 'cannon') { if (e.button === 0) this.cannon.fire(); else if (e.button === 2) this.release(); return true; }
    if (c.k === 'place') {
      if (e.button === 2) { this.release(); return true; }
      if (e.button === 0) { const g = this.g.groundAt(e.clientX, e.clientY); if (g) { const err = this.build(c.id, { x: g.x, z: g.z }); if (err) this.alert(err, 'warn', undefined, 'place-err'); else if (!e.shiftKey) this.release(); } }
      return true;
    }
    if (c.k === 'arm' || c.k === 'drone') {
      if (e.button === 2) { this.release(); return true; }
      if (e.button === 0) {
        // clicking another arm swaps control to it
        const hit = this.pick(e.clientX, e.clientY);
        if (hit?.kind === 'arm' && c.k === 'arm' && hit.ref !== c.arm) { this.control('arm:' + hit.ref.id); return true; }
        this.lmb = true; this.toolDown(); return true;
      }
      return false;
    }
    if (e.button === 0) {
      const hit = this.pick(e.clientX, e.clientY);
      if (!hit) return false;
      sfx('click', 1, 0.6);
      if (hit.kind === 'arm') { this.control('arm:' + hit.ref.id); return true; }
      this.select(hit);
      if (hit.kind === 'drone' && e.detail >= 2) this.control('drone:' + hit.ref.id);
      return true;
    }
    if (e.button === 2) return this.order(e.clientX, e.clientY, e.shiftKey);
    return false;
  }
  pointerUp(e: PointerEvent) { if (e.button === 0 && this.lmb) { this.lmb = false; this.toolUp(); } }
  select(s: Sel | null) {
    const prevFlag = this.selFlag(this.sel); if (prevFlag) prevFlag.value = 1;
    this.sel = s;
    const f = this.selFlag(s); if (f) f.value = 3;
    this.g.emit('colony-select', s);
  }
  private selFlag(s: Sel | null) { if (!s) return null; return s.kind === 'pod' ? this.pod.flag : s.kind === 'drone' || s.kind === 'crew' || s.kind === 'struct' ? s.ref.flag : null; }
  /** right-click: a wreck piece is stripped (the selected carrier, else an arm that reaches it, else the carrier); with
   *  the pod or nothing selected, a seam, rock or tree in an arm's reach is worked by its claw, one past every arm's
   *  reach by the carrier drone's winch grab; a selected carrier works the seam, rock or tree it is sent to; else the
   *  selected drone or teammate is ordered */
  private order(mx: number, my: number, queue: boolean) {
    const s = this.sel;
    const piece = this.pieceAt(mx, my);
    if (piece) {
      const by = s?.kind === 'drone' && s.ref.kind === 'carrier' ? s.ref : null;
      const why = this.salvage.order(piece, by);
      if (why) { this.alert(why, 'warn', undefined, 'salvage-why'); sfx('deny'); }
      else { this.ping(new THREE.Vector3(piece.x, piece.y, piece.z), 0xf0c050); sfx('click', 1.3, 0.5); }
      return true;
    }
    const gp = this.g.groundAt(mx, my); if (!gp) return false;
    if (!s || s.kind === 'pod') {
      const src = this.salvage.sourceAt(gp.x, gp.z);
      const arms = this.arms.filter((a) => a.kind === 'manipulator' && a.hp > 0 && !a.controlled && this.fitOf(a) >= 1 && a.inReach(gp.x, gp.z));
      if (typeof src === 'string') { if (src.startsWith('TOO HARD') || src.startsWith('NOTHING LOOSE')) { this.alert(src, 'warn', undefined, 'claw-why'); sfx('deny'); return true; } return false; }
      if (!arms.length) {
        // past the arms' reach: the carrier drone's winch grab
        if (!this.drones.some((d) => d.kind === 'carrier')) return false;
        const why = this.salvage.mineFar(gp.x, gp.z);
        if (why) { this.alert(why, 'warn', undefined, 'claw-why'); sfx('deny'); } else { this.ping(gp, 0xf0c050); sfx('click', 1.2, 0.5); }
        return true;
      }
      const arm = arms.find((a) => !a.job) ?? arms[0];
      const why = this.salvage.mineAt(arm, gp.x, gp.z);
      if (why) { this.alert(why, 'warn', undefined, 'claw-why'); sfx('deny'); } else { this.ping(gp, 0xf0c050); sfx('click', 1.2, 0.5); }
      return true;
    }
    if (s.kind === 'drone') {
      const d = s.ref; if (this.fitOf(d) < 1) return true;
      if (this.signalAt(gp.x, gp.z) <= 0.05) { this.alert('Out of signal range', 'warn', undefined, 'sig'); sfx('deny'); return true; }
      if (d.kind === 'carrier') {
        const src = this.salvage.sourceAt(gp.x, gp.z);
        if (typeof src !== 'string' && src.k !== 'piece') {
          const why = this.salvage.droneMineAt(d, gp.x, gp.z);
          if (why) { this.alert(why, 'warn', undefined, 'claw-why'); sfx('deny'); } else { this.ping(gp, 0xf0c050); sfx('click', 1.2, 0.5); }
          return true;
        }
      }
      if (d.limping) { this.alert(`${d.name}: battery flat, limping home`, 'warn', undefined, 'limp-' + d.id); sfx('deny'); return true; }
      if (d.order?.k === 'salvage' || d.order?.k === 'mine' || d.resume) this.salvage.cancel(d);
      d.order = { k: 'move', x: gp.x, z: gp.z }; d.docked = false;
      this.ping(gp, 0x7fd48a); sfx('click', 1.3, 0.5); return true;
    }
    if (s.kind === 'crew') {
      const t = s.ref; if (!t.alive) return true;
      const hit = this.pick(mx, my), cr = this.g.pickCreature(mx, my, (c) => !c.dead && c.faction !== 'veyr');
      let job: Job;
      if (cr) job = { k: 'defend', x: cr.x, z: cr.z, target: cr, label: 'ENGAGING' };
      else if (hit?.kind === 'struct' && !hit.ref.done) job = { k: 'build', x: hit.ref.x, z: hit.ref.z, target: hit.ref };
      else if (hit?.kind === 'struct' || hit?.kind === 'drone') job = hit.ref.hp < hit.ref.maxHp ? { k: 'repair', x: hit.ref.x, z: hit.ref.z, target: hit.ref } : { k: 'inspect', x: hit.ref.x, z: hit.ref.z, target: hit.ref };
      else if (hit?.kind === 'pod') job = this.pod.hp < this.pod.maxHp ? { k: 'repair', x: this.pod.door.x, z: this.pod.door.z, target: this.pod } : { k: 'refill', x: 0, z: 0, label: 'BACK TO THE POD' };
      else job = { k: 'move', x: gp.x, z: gp.z };
      t.order(job, queue);
      this.ping(gp, 0xd9a43a); sfx('click', 1.1, 0.5);
      return true;
    }
    return false;
  }
  /** the wreck piece under the pointer */
  pieceAt(mx: number, my: number) { const w = this.salvage.wreck; return w ? w.pick(new THREE.Vector2((mx / innerWidth) * 2 - 1, -(my / innerHeight) * 2 + 1), this.g.cam.cam) : null; }
  /** SALVAGE WRECK: queue every piece left (the arms take what they reach, the carrier the rest). '' or why not */
  salvageAll(): string {
    const w = this.salvage.wreck; if (!w || !w.left().length) return 'Nothing left on the wreck';
    const n = this.salvage.all();
    this.alert(`SALVAGE: ${n} PIECES QUEUED`, 'info', undefined, 'salvage-all'); sfx('click', 1.2, 0.5);
    return '';
  }
  private ping(p: THREE.Vector3, col: number) { this.g.fx.burst(p.x, p.y + 0.1, p.z, 8, col, { glow: true, up: 0.8, speed: 1.2, size: 2, life: 0.5 }); }
  /** keys: true when used */
  key(e: KeyboardEvent): boolean {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (this.fail$.on) return true;
    if (!this.ready) { return false; }
    if (k === ' ') { this.g.paused = !this.g.paused; sfx('click', this.g.paused ? 0.7 : 1.2, 0.6); this.g.emit('time', { paused: this.g.paused, speed: this.g.speed }); return true; }
    // polish 3: the number keys 1-8 belong to the tool rack (HUD v10); the clock steps with + and - (or its throttle)
    if ((k === '+' || k === '=' || k === '-') && !e.ctrlKey && !e.altKey) { if (k === '-' && this.g.speed <= 1) { if (!this.g.paused) this.togglePause(); } else this.setSpeed(this.g.paused && k !== '-' ? this.g.speed : this.g.speed + (k === '-' ? -1 : 1)); return true; }
    if (k === 'Escape' && this.fabPanel.open) { this.fabPanel.close(); return true; }
    if (k === 'c' && this.ctl.k === 'rts' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) { this.fabPanel.toggle(); return true; }
    if (k === 'Escape') { if (this.ctl.k !== 'rts') { this.release(); return true; } if (this.sel) { this.select(null); return true; } return false; }
    if (k === 'h' || k === 'Home') { this.g.cam.lookAt(this.pod.x, this.pod.z); return true; }
    if (this.ctl.k === 'drone') { this.keysDown.add(k); if ('wasdrf'.includes(k) || k === 'Shift') return true; }
    if (this.ctl.k === 'arm' && (k === '[' || k === ']')) { this.cycleArmTool(k === ']' ? 1 : -1); return true; }
    if (k === 'Enter' && this.sel?.kind === 'drone') { this.control('drone:' + this.sel.ref.id); return true; }
    return false;
  }
  setSpeed(n: number) { this.g.speed = clamp(n, 1, 3); this.g.paused = false; sfx('click', 0.8 + n * 0.2, 0.5); this.g.emit('time', { paused: false, speed: this.g.speed }); }
  togglePause() { this.g.paused = !this.g.paused; this.g.emit('time', { paused: this.g.paused, speed: this.g.speed }); }
  cycleArmTool(d: number) {
    const c = this.ctl; if (c.k !== 'arm') return;
    const ts = (Object.keys(TOOLS) as ToolId[]).filter((t) => TOOLS[t].arms.includes(c.arm.kind));
    const i = ts.indexOf(c.tool); c.tool = ts[(i + d + ts.length) % ts.length]; sfx('click', 1.5, 0.4);
  }
  /** what is under the pointer: an arm, a drone, a teammate, a structure or the pod */
  pick(mx: number, my: number): Sel | null {
    const cam = this.g.cam.cam;
    _ray.setFromCamera(new THREE.Vector2((mx / innerWidth) * 2 - 1, -(my / innerHeight) * 2 + 1), cam);
    const objs: THREE.Object3D[] = [this.pod.model.root, ...this.drones.map((d) => d.root), ...this.teammates.filter((t) => t.root.visible).map((t) => t.root), ...this.structures.map((s) => s.root)];
    const hits = _ray.intersectObjects(objs, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      if ((h.object as THREE.Mesh).material && ((h.object as THREE.Mesh).material as THREE.Material).transparent && (h.object as THREE.Mesh).material instanceof THREE.ShaderMaterial) continue;
      while (o) { const s = o.userData.sel; if (s) return s.kind === 'pod' ? { kind: 'pod' } : s; if (o.userData.arm) return { kind: 'arm', ref: o.userData.arm }; o = o.parent; }
    }
    // small things: a screen-space test for the crew and drones
    let best: Sel | null = null, bd = 26;
    for (const t of this.teammates) { if (!t.root.visible) continue; const [sx, sy, ok] = this.g.screenOf(t.x, t.y + 1, t.z); const d = Math.hypot(sx - mx, sy - my); if (ok && d < bd) { bd = d; best = { kind: 'crew', ref: t }; } }
    for (const d0 of this.drones) { const [sx, sy, ok] = this.g.screenOf(d0.x, d0.y, d0.z); const d = Math.hypot(sx - mx, sy - my); if (ok && d < bd) { bd = d; best = { kind: 'drone', ref: d0 }; } }
    return best;
  }

  // ------------------------------------------------------------------ tools
  private toolDown() {
    const c = this.ctl;
    if (c.k === 'arm') {
      const a = c.arm, t = c.tool, def = TOOLS[t];
      if (!this.vitals.powerOk) { this.alert('NO POWER for the arm', 'warn', undefined, 'nopw'); sfx('deny'); return; }
      if (def.hold) { a.working = true; return; }
      if (this.useCd > 0) return;
      this.useCd = def.cd / (1 + (a.level - 1) * 0.2);
      const p = a.tip(_v);
      if (t === 'scanner') this.scanAt(p, 2.5 + a.level * 0.5, a.name);
      else if (t === 'sampler') this.sampleAt(p, a.name);
      else if (t === 'seeder') this.seedAt(p);
      else if (t === 'grab') this.grabOrThrow(a);
      this.vitals.spend(def.kw * 0.05);
    } else if (c.k === 'drone') {
      const d = c.drone, t = c.tool; if (!t) return;
      const def = TOOLS[t];
      if (def.hold) { d.working = true; return; }
      if (this.useCd > 0) return;
      this.useCd = def.cd;
      const p = d.tip(_v); p.y = this.g.world.surfaceY(p.x, p.z);
      if (t === 'scanner') this.scanAt(p, 4 + d.level, d.name);
      else if (t === 'sampler') this.sampleAt(p, d.name);
      else if (t === 'seeder') this.seedAt(p);
      else if (t === 'carry') this.hookOrDrop(d);
      d.battery = Math.max(0, d.battery - 1.5);
    }
  }
  private toolUp() {
    const c = this.ctl;
    if (c.k === 'arm') { c.arm.working = false; if (c.tool === 'lift') this.dropLifted(c.arm); }
    if (c.k === 'drone') c.drone.working = false;
  }
  /** a scan sweep at p: the nearest creature, else seams (buried ones too), else the plants */
  scanAt(p: THREE.Vector3, r: number, by: string) {
    const g = this.g;
    let cr: Creature | null = null, bd = r;
    g.world.near(p.x, p.z, r, (c) => { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; cr = c; } });
    this.sweep(p, r, 0x7fd48a);
    sfx('zap', 2.4, 0.3);
    if (cr) {
      const c = cr as Creature;
      floatText(g, c.x, c.y + c.size + 0.6, c.z, `SCANNED: ${c.sp.name.toUpperCase()}`, 'good' as never, { life: 2.4 });
      g.emit('scan', { kind: 'creature', species: c.sp.name, sp: c.sp, creature: c, x: c.x, z: c.z, by });
      this.select({ kind: 'creature', ref: c });
      return;
    }
    const found = g.region.scan(p.x, p.z, r + 3);
    const dep = g.region.deposits.find((d) => d.amount > 0 && Math.hypot(d.x - p.x, d.z - p.z) < d.r + r);
    if (found.length || dep) {
      const d = dep ?? g.region.deposits[found[0]];
      floatText(g, d.x, g.region.heightAt(d.x, d.z) + 1.4, d.z, `SEAM: ${(d.item ?? d.ore ?? d.kind).toString().toUpperCase()} · ${Math.round(d.amount)}`, 'good' as never, { life: 2.6 });
      g.emit('scan', { kind: 'deposit', deposit: d, x: d.x, z: d.z, by, revealed: found.length });
      return;
    }
    let plants = 0; g.world.flora.near?.(p.x, p.z, r, () => { plants++; });
    floatText(g, p.x, p.y + 1, p.z, plants ? `FLORA SURVEYED · ${plants} PLANTS` : 'NOTHING OF NOTE', 'info' as never, { life: 2 });
    g.emit('scan', { kind: plants ? 'flora' : 'ground', n: plants, x: p.x, z: p.z, by });
  }
  /** a sensor mast's or scout's area scan */
  scanArea(x: number, z: number, r: number, by: Structure | Drone) {
    let n = 0; this.g.world.near(x, z, r, (c) => { if (!c.dead && c.faction !== 'veyr') { n++; this.g.emit('scan', { kind: 'creature', species: c.sp.name, sp: c.sp, creature: c, x: c.x, z: c.z, by: by.name, passive: true }); } });
    this.g.region.scan(x, z, r);
    this.sweep(new THREE.Vector3(x, this.g.region.heightAt(x, z), z), r, 0x9ad8ff);
    this.alert(`${by.name}: area scan, ${n} contacts`, 'info');
  }
  private sweep(p: THREE.Vector3, r: number, col: number) {
    const fx = this.g.fx, c = new THREE.Color(col).multiplyScalar(2);
    for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; fx.glow.emit(p.x, p.y + 0.2, p.z, Math.cos(a) * r * 2, 0.2, Math.sin(a) * r * 2, c, 1, 2.5, 0.5, 0, 2.2); }
  }
  sampleAt(p: THREE.Vector3, by: string) {
    const g = this.g; let cr: Creature | null = null, bd = 2.6;
    g.world.near(p.x, p.z, 2.6, (c) => { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; cr = c; } });
    vfx2d.play('spark', p.x, p.y, p.z, { scale: 0.25, ramp: 'glowTeal' as never, emit: 6, speed: 1.6, vel: [0, 1, 0], grav: 2 });
    sfx('squelch', 1.6, 0.4);
    if (cr) {
      const c = cr as Creature;
      if (!c.dead) { g.world.damage(c, 2, null); c.stunT = Math.max(c.stunT, 0.6); }
      // a biopsy: the beast's own tissue (the Sampler and the Sequencer work it into a gene vial)
      const it: ItemId | null = ITEMS['tissue_sample'] ? 'tissue_sample' : null;
      if (it) this.gather(it, 1, c.x, c.y + c.size * 0.5, c.z);
      floatText(g, c.x, c.y + c.size + 0.5, c.z, `TISSUE SAMPLE: ${c.sp.name.toUpperCase()}`, 'good' as never, { life: 2.2 });
      g.emit('sample', { kind: 'creature', species: c.sp.name, sp: c.sp, x: c.x, z: c.z, by, item: it });
      return;
    }
    // a plant: its own seed (the planters and the grow shed learn the species from it, src/inv/storage.ts learnSeed)
    const fl = g.world.flora; let pi = -1, pd = 4;
    fl.near?.(p.x, p.z, 2, (i: number, d2: number) => { if (d2 < pd && fl.bio[i] > 0.1) { pd = d2; pi = i; } });
    if (pi >= 0) {
      const sp = fl.species[fl.sp[pi]], it = seedOfArch(sp.arch);
      if (ITEMS[it]) this.gather(it, 1, fl.x[pi], p.y, fl.z[pi]);
      floatText(g, p.x, p.y + 1, p.z, `SEED: ${sp.name.toUpperCase()}`, 'good' as never, { life: 2.2 });
      g.emit('sample', { kind: 'plant', x: p.x, z: p.z, by, item: it, species: sp.name });
      return;
    }
    // a core of the ground: what the seam there is made of, else soil (it comes out of the deposit)
    const dep = g.region.depositAt(p.x, p.z, 1.5);
    if (dep >= 0) { const d = g.region.deposits[dep]; if (d.amount >= 1) { d.amount -= 1; this.gather(d.item ?? 'ore', 1, p.x, p.y, p.z); } }
    else if (ITEMS['soil']) this.gather('soil', 1, p.x, p.y, p.z);
    floatText(g, p.x, p.y + 1, p.z, dep >= 0 ? 'ROCK CORE' : 'SOIL CORE', 'info' as never, { life: 2 });
    g.emit('sample', { kind: dep >= 0 ? 'rock' : 'soil', x: p.x, z: p.z, by });
  }
  /** the seeder sows one of THIS planet's species the colony has a seed of (the last one learned first): the real
   *  plant (world/flora, drawn by plantArt) grows in where the arm puts it, paid with that species' own seed */
  seedAt(p: THREE.Vector3) {
    const g = this.g, fl = g.world.flora, S = fl.species;
    const known = [...g.run.plants].reverse().map((pp) => { const k = S.findIndex((s) => s.name === pp.name); return k >= 0 ? { pp, k, sp: S[k], seed: seedOfArch(S[k].arch) } : null; }).filter((x): x is NonNullable<typeof x> => !!x);
    const pick = known.find((x) => this.stock.count(x.seed) >= 1);
    if (!pick) { this.alert(known.length ? 'No seed of a known plant in the stores' : 'No seeds yet: sample a plant to take its seed', 'warn', undefined, 'seed-n'); return; }
    if (g.region.isWater(p.x, p.z) !== !!pick.sp.water) { this.alert(pick.sp.water ? `${pick.sp.name} grows in water` : 'Cannot plant in water', 'warn', undefined, 'seed-w'); return; }
    let crowded = false; fl.near(p.x, p.z, pick.sp.tree ? 1.6 : 0.55, (i: number) => { if (fl.bio[i] > 0.05) crowded = true; });
    if (crowded) { this.alert('Too crowded to sow here', 'warn', undefined, 'seed-c'); return; }
    if (!this.g.factory.take(pick.seed, 1)) return;
    const i = fl.addPlant(pick.k, pick.pp.seed, p.x, p.z);
    if (i < 0) { this.stock.put(pick.seed, 1, p.x, p.z); this.alert('The ground here will take no more', 'warn', undefined, 'seed-f'); return; }
    fl.setGrow(i, 0.08);
    this.seedlings.push({ i, t: 0 });
    vfx2d.play('dust', p.x, p.y, p.z, { scale: 0.5, ramp: 'soil' as never });
    sfx('grow', 1.2, 0.6);
    floatText(g, p.x, p.y + 0.8, p.z, `SOWN: ${pick.sp.name.toUpperCase()}`, 'good' as never, { life: 1.8 });
    g.emit('plant-seed', { x: p.x, z: p.z, species: pick.sp.name });
  }
  /** a real item taken from the world (a sample, a core, a carcass): into the hold, the 'gather' event */
  private gather(item: ItemId, n: number, x: number, y: number, z: number) {
    const st = (this.g as unknown as { storage?: { gather(item: ItemId, n: number, x: number, y: number, z: number): number } }).storage;
    return st ? st.gather(item, n, x, y, z) : this.stock.put(item, n, x, z);
  }
  private grabOrThrow(a: Arm) {
    const g = this.g;
    if (a.holding) {
      const c = a.holding; a.holding = null;
      const T = this.target, from = a.tip(_v);
      const dx = T.x - from.x, dz = T.z - from.z, d = Math.max(1, Math.hypot(dx, dz)), tFlight = clamp(d / 12, 0.5, 1.4);
      const vy = (T.y - from.y) / tFlight + 0.5 * 14 * tFlight;
      this.thrown.push({ c, vx: dx / tFlight, vy, vz: dz / tFlight, h: from.y });
      sfx('pulse', 1.4, 0.6); g.cam.shake(0.15, 0.2);
      floatText(g, from.x, from.y + 0.8, from.z, 'THROWN', 'warn' as never, { life: 1.2 });
      return;
    }
    const p = a.tip(_v); let best: Creature | null = null, bd = 2.2 + a.level * 0.4;
    g.world.near(p.x, p.z, bd, (c) => { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd && c.mass < 60 * a.level) { bd = d; best = c; } });
    if (!best) { a.float('NOTHING TO GRAB', 'warn'); sfx('deny', 1, 0.4); return; }
    a.holding = best; (best as Creature).mind = 'held'; (best as Creature).order = null;
    sfx('zap', 0.8, 0.6); a.sparks(8, 'violet');
  }
  private hookOrDrop(d: Drone) {
    const g = this.g;
    if (d.cargo) { this.salvage.drop(d); return; }
    if (d.load) {
      // the grab opens over the crate it is for (or by the hatch); anywhere else it stays shut
      const at = this.salvage.dropAt(d), h = d.tip(_v);
      if (Math.hypot(h.x - at.x, h.z - at.z) < 2.2) this.salvage.unloadLoad(d);
      else { floatText(g, h.x, h.y + 0.4, h.z, 'FLY THE GRAB OVER THE CRATE OR THE HATCH', 'warn' as never, { life: 1.4 }); sfx('deny'); }
      return;
    }
    if (d.carrying) { const c = d.carrying; d.carrying = null; c.air = 0; c.mind = 'idle'; sfx('hit', 1, 0.5); return; }
    // a wreck piece under the hook: the winch goes down and cuts it free while the drone holds over it
    const p = d.tip(_v), piece = this.salvage.wreck?.at(p.x, p.z, 0.7);
    if (piece) {
      if (piece.by && piece.by !== d) { floatText(g, p.x, p.y, p.z, 'ANOTHER UNIT IS ON IT', 'warn' as never, { life: 1.2 }); return; }
      if (d.winch === piece) { piece.by = null; d.winch = null; d.working = false; return; }
      d.winch = piece; piece.by = d; sfx('hit', 1.6, 0.4);
      floatText(g, piece.x, piece.y + 1, piece.z, `WINCH DOWN: ${piece.name.toUpperCase()} · HOLD STEADY`, 'info' as never, { life: 1.6 });
      return;
    }
    let best: Creature | null = null, bd = 2.4;
    g.world.near(p.x, p.z, bd, (c) => { const dd = Math.hypot(c.x - p.x, c.z - p.z); if (dd < bd && c.mass < 45) { bd = dd; best = c; } });
    if (!best) { floatText(g, p.x, p.y, p.z, 'NOTHING TO HOOK', 'warn' as never, { life: 1.2 }); return; }
    d.carrying = best; sfx('hit', 1.4, 0.5);
    this.alert(`${d.name} hooked a ${(best as Creature).sp.name}`, 'info');
  }
  /** a carrier came home with something on the hook */
  deliver(d: Drone) {
    const c = d.carrying; if (!c) return; d.carrying = null; c.air = 0;
    if (c.dead) {
      // a carcass is butchered at the pod: what that body is made of (src/inv/storage.ts carcass table), not a lump
      const st = (this.g as unknown as { storage?: { butcher?(c: Creature, x: number, z: number): Record<string, number> } }).storage;
      const got = st?.butcher?.(c, this.pod.x, this.pod.z) ?? {};
      const words = Object.entries(got).map(([k, n]) => `${n} ${(ITEMS[k]?.name ?? k).toLowerCase()}`).join(', ');
      this.alert(`${d.name} delivered: ${c.sp.name} carcass${words ? ` (${words})` : ''}`, 'good'); c.digest = 0; c.bio = 0; c.mesh.visible = false;
    }
    else { c.x = this.pod.door.x + 1.5; c.z = this.pod.door.z + 1.5; c.mind = 'idle'; this.g.emit('specimen-delivered', { creature: c, sp: c.sp }); this.alert(`${d.name} delivered a live ${c.sp.name}`, 'good'); }
  }
  private dropLifted(by: object) {
    for (let i = this.lifted.length - 1; i >= 0; i--) { const l = this.lifted[i]; if (l.by !== by) continue; this.thrown.push({ c: l.c, vx: 0, vy: 0, vz: 0, h: l.c.y + l.c.air }); this.lifted.splice(i, 1); }
  }
  /** a gravitation pole's field (or a projector) acting on what is inside */
  fieldTick(s: Structure, dt: number) {
    const g = this.g;
    g.world.near(s.x, s.z, FIELD_R, (c) => {
      if (c.dead && c.digest <= 0) return;
      const dx = c.x - s.x, dz = c.z - s.z, d = Math.hypot(dx, dz) || 0.1;
      if (s.mode === 'lift') {
        let l = this.lifted.find((x) => x.c === c); if (!l) { l = { c, h: 0, by: s }; this.lifted.push(l); }
        l.h = Math.min(2.2, l.h + dt * 1.2); c.air = l.h + Math.sin(g.world.time * 2 + c.id) * 0.1; c.stunT = Math.max(c.stunT, 0.3);
      } else if (s.mode === 'push') { const k = (1 - d / FIELD_R) * 5 * dt; c.x += (dx / d) * k; c.z += (dz / d) * k; c.stunT = Math.max(c.stunT, 0.15); if (c.mind !== 'flee' && !c.dead) { c.mind = 'flee'; c.fleeT = 2; } }
      else if (s.mode === 'pull' && d > 1.2) { const k = Math.min(d - 1.2, 3 * dt); c.x -= (dx / d) * k; c.z -= (dz / d) * k; c.stunT = Math.max(c.stunT, 0.15); }
      c.y = g.world.surfaceY(c.x, c.z);
    });
    // anything that drifted out of a lift field falls
    for (let i = this.lifted.length - 1; i >= 0; i--) { const l = this.lifted[i]; if (l.by === s && (Math.hypot(l.c.x - s.x, l.c.z - s.z) > FIELD_R + 0.5 || s.mode !== 'lift')) { this.thrown.push({ c: l.c, vx: 0, vy: 0, vz: 0, h: l.c.y + l.c.air }); this.lifted.splice(i, 1); } }
  }
  private armWork(a: Arm, t: ToolId, dt: number) {
    const g = this.g, p = a.tip(_v), pw = this.vitals.powerOk;
    if (!pw) { a.working = false; return; }
    if (t === 'claw') { this.salvage.claw(a, dt, true); return; }
    const lvl = ToolSlots.mult(a.level);
    if (t === 'drill') {
      const R = g.region, gy = g.world.surfaceY(p.x, p.z);
      if (p.y - gy > 0.9) { if (Math.random() < dt * 4) a.float('BIT NOT ON THE GROUND', 'warn'); return; }
      const di = R.depositAt(p.x, p.z, 1.2), acc = (this as unknown as { drillAcc: number });
      acc.drillAcc = (acc.drillAcc ?? 0) + dt * 0.9 * lvl;
      if (Math.random() < dt * 14) vfx2d.play('dust', p.x, gy + 0.1, p.z, { scale: 0.6, ramp: di >= 0 ? 'rust' as never : 'soil' as never });
      if (Math.random() < dt * 10) a.sparks(3);
      if (Math.random() < dt * 5) sfx('crack', 1.8, 0.15);
      g.cam.shake(0.02, 0.1);
      if (acc.drillAcc >= 1) {
        acc.drillAcc -= 1;
        if (di >= 0) { const d = R.deposits[di], item = d.item ?? (d.kind === 'crystal' ? 'crystal' : 'ore'); d.amount = Math.max(0, d.amount - 1); this.stock.put(item, 1, p.x, p.z); floatText(g, p.x, gy + 1.2, p.z, `+1 ${(ITEMS[item]?.name ?? item).toUpperCase()}`, 'good' as never, { life: 1.4 }); g.emit('drilled', { item, x: p.x, z: p.z }); }
        else { const it = ITEMS['gravel'] ? 'gravel' : ITEMS['rocks'] ? 'rocks' : 'soil'; if (Math.random() < 0.5) { this.stock.put(it, 1, p.x, p.z); floatText(g, p.x, gy + 1.2, p.z, `+1 ${(ITEMS[it]?.name ?? it).toUpperCase()}`, 'info' as never, { life: 1.2 }); } }
      }
    } else if (t === 'weld') {
      const tgt = this.weldTarget(p, 2.2);
      if (Math.random() < dt * 16) vfx2d.play('spark', p.x, p.y, p.z, { scale: 0.22, ramp: 'glowTeal' as never, emit: 3, speed: 3, vel: [0, 1, 0], grav: 8 });
      if (Math.random() < dt * 6) sfx('zap', 2.6, 0.08);
      if (tgt) { tgt.repair(dt * 22 * lvl); if (Math.random() < dt * 2) floatText(g, p.x, p.y + 0.6, p.z, 'WELDING', 'good' as never, { life: 0.8 }); }
    } else if (t === 'lift') {
      const T = this.target, r = 3 * lvl;
      g.world.near(T.x, T.z, r, (c) => { let l = this.lifted.find((x) => x.c === c); if (!l) { l = { c, h: 0, by: a }; this.lifted.push(l); } l.h = Math.min(2.6, l.h + dt * 1.6); c.air = l.h; c.stunT = Math.max(c.stunT, 0.3); c.mind = 'held'; });
      if (Math.random() < dt * 20) { const an = Math.random() * Math.PI * 2, rr = Math.random() * r; g.fx.glow.emit(T.x + Math.cos(an) * rr, T.y + 0.1, T.z + Math.sin(an) * rr, 0, 2.2, 0, new THREE.Color(0x9a8aff).multiplyScalar(2), 1, 2.4, 0.8, 0, 0.5); }
      if (Math.random() < dt * 8) g.fx.arc(a.tip(_v2), new THREE.Vector3(T.x, T.y + 1, T.z), 0.12, 0x9a8aff, 0.2);
    }
  }
  /** the most damaged repairable thing within r of p */
  private weldTarget(p: THREE.Vector3, r: number): { hp: number; maxHp: number; repair(n: number): void } | null {
    let best: { hp: number; maxHp: number; repair(n: number): void } | null = null, bk = 1;
    const consider = (x: number, y: number, z: number, o: { hp: number; maxHp: number; repair(n: number): void }, rr = r) => { if (o.hp >= o.maxHp) return; const d = Math.hypot(p.x - x, p.y - y, p.z - z); if (d < rr && o.hp / o.maxHp < bk) { bk = o.hp / o.maxHp; best = o; } };
    consider(this.pod.x, p.y, this.pod.z, this.pod, POD_R + r);
    for (const a of this.arms) { const q = a.pivot(_v2); consider(q.x, q.y, q.z, a, r + 2); }
    for (const d of this.drones) consider(d.x, d.y, d.z, d);
    for (const s of this.structures) consider(s.x, p.y, s.z, s, r + s.radius);
    return best;
  }

  // ------------------------------------------------------------------ crew
  /** what a teammate should do next when nobody told them */
  pickJob(t: Teammate): Job | null {
    const g = this.g, R = this.controlRadius - 4;
    // defend: something hostile close to the pod or the crew
    let threat: Creature | null = null, td = 13;
    g.world.near(this.pod.x, this.pod.z, 16, (c) => { if (c.dead || c.faction === 'veyr') return; const hostile = c.mind === 'hunt' || c.mind === 'attack' || c.mind === 'stalk' || c.sp.role === 'apex' || c.sp.role === 'stalker'; if (!hostile) return; const d = Math.hypot(c.x - t.x, c.z - t.z); if (d < td) { td = d; threat = c; } });
    if (threat) return { k: 'defend', x: (threat as Creature).x, z: (threat as Creature).z, target: threat, label: 'DEFENDING THE SETTLEMENT' };
    const unfinished = this.structures.find((s) => !s.done);
    if (unfinished && (t.role === 'engineer' || Math.random() < 0.5)) return { k: 'build', x: unfinished.x, z: unfinished.z, target: unfinished };
    if (t.role === 'engineer') {
      const hurt = [...this.structures, ...this.drones].filter((x) => x.hp < x.maxHp * 0.85).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (hurt) return { k: 'repair', x: hurt.x, z: hurt.z, target: hurt };
      if (this.pod.hp < this.pod.maxHp * 0.85) return { k: 'repair', x: this.pod.door.x, z: this.pod.door.z, target: this.pod, label: 'PATCHING THE HULL' };
      const s = this.structures[Math.floor(Math.random() * Math.max(1, this.structures.length))];
      if (s && Math.random() < 0.4) return { k: 'inspect', x: s.x, z: s.z, target: s };
    }
    if (t.role === 'biologist' && Math.random() < 0.6) {
      // a plant or a creature within the colony's ground
      const a = Math.random() * Math.PI * 2, d = 6 + Math.random() * (R - 6), x = this.pod.x + Math.cos(a) * d, z = this.pod.z + Math.sin(a) * d;
      if (!g.region.isWater(x, z)) return { k: 'sample', x, z, label: 'TAKING SAMPLES' };
    }
    if (Math.random() < 0.5) { const a = Math.random() * Math.PI * 2, d = 4.5 + Math.random() * 4; return { k: 'inspect', x: this.pod.x + Math.cos(a) * d, z: this.pod.z + Math.sin(a) * d, label: 'INSPECTING' }; }
    return null;
  }
  inspected(t: Teammate, j: Job) { t.morale = Math.min(100, t.morale + 1); this.g.emit('inspect', { by: t.id, target: j.target, x: j.x, z: j.z }); }
  crewSample(t: Teammate, j: Job) { this.sampleAt(new THREE.Vector3(j.x, this.g.region.heightAt(j.x, j.z), j.z), t.short); }
  teammateDied(t: Teammate) {
    this.losses++;
    this.alert(`${t.name.toUpperCase()} IS DEAD · ${t.causeOfDeath.toUpperCase()}`, 'crit', new THREE.Vector3(t.x, t.y + 1, t.z));
    for (const o of this.teammates) if (o.alive) o.morale = Math.max(0, o.morale - 30);
    this.g.emit('teammate-died', { id: t.id, name: t.name, cause: t.causeOfDeath });
  }
  /** the story agent's staging switch: all crew AI stands down (or resumes) */
  stageTeammates(on: boolean) { for (const t of this.teammates) { if (on) { t.staged = true; t.job = null; t.state = t.alive ? 'scripted' : 'dead'; } else t.release(); } }
  teammate(id: string) { return this.teammates.find((t) => t.id === id) ?? null; }
  droneDown(d: Drone) {
    this.alert(`${d.name} DESTROYED`, 'bad', new THREE.Vector3(d.x, d.y, d.z));
    this.g.fx.burst(d.x, d.y, d.z, 30, 0xffa040, { glow: true, speed: 4, up: 3, size: 3, life: 0.8 });
    vfx2d.play('smoke', d.x, d.y, d.z, { scale: 1 });
    if (this.ctl.k === 'drone' && this.ctl.drone === d) this.release();
    d.dispose(); this.drones.splice(this.drones.indexOf(d), 1); this.padsUsed.delete(d.pad);
    if (this.sel?.kind === 'drone' && this.sel.ref === d) this.select(null);
  }
  structureDown(s: Structure) {
    this.alert(`${s.name} DESTROYED`, 'bad', new THREE.Vector3(s.x, s.y + 2, s.z));
    vfx2d.play('smoke', s.x, s.y + 1, s.z, { scale: 2 }); this.g.fx.burst(s.x, s.y + 1, s.z, 40, 0xffa040, { glow: true, speed: 4, up: 4, size: 3, life: 1 });
    if (s.order) { this.sites?.cancelOrder(s.order); s.order = null; }
    s.dispose(); this.structures.splice(this.structures.indexOf(s), 1);
    if (this.sel?.kind === 'struct' && this.sel.ref === s) this.select(null);
  }

  // ------------------------------------------------------------------ failure, saves
  /** the colony is lost: collapse (power, oxygen, food, workers), the pod destroyed, or the mission recalled */
  fail(reason: FailReason, detail?: string) {
    if (this.failed) return;
    this.failed = reason;
    this.release();
    this.g.paused = true;
    this.g.emit('colony-fail', { reason, detail });
    this.fail$.show(reason, detail);
  }
  /** the game screen is back on top (a screen pushed over it popped) */
  resumed() { /* V9: nothing to close (there is no ship link) */ }
  get saveKey() { return `oddworld.colony.${this.g.opts.seed}`; }
  snapshot() {
    const f = this.g.factory as unknown as { inventory?: Record<string, number> };
    return {
      v: 2, t: this.g.world.time, sol: this.sol, day: this.g.world.day, vitals: this.vitals.toJSON(), podHp: this.pod.hp, braced: this.pod.braced, boom: !!this.boom, yaw: this.pod.yaw,
      arms: this.arms.filter((a) => !this.fitting.some((f) => f.ref === a)).map((a) => ({ kind: a.kind, hp: a.hp, i: a.hpt.i })),
      drones: this.drones.filter((d) => !this.fitting.some((f) => f.ref === d)).map((d) => ({ kind: d.kind, hp: d.hp, battery: d.battery, ...(d.load ? { load: { ...d.load } } : {}) })),
      structures: this.structures.map((s) => ({ kind: s.kind, x: s.x, z: s.z, hp: s.hp, progress: s.progress, mode: s.mode, ...(s.order ? { order: { got: { ...s.order.got }, work: s.order.work } } : {}) })),
      // orders under way: what has arrived and the work done (a resumed save carries on; nothing is refunded twice)
      fits: this.fitting.filter((f) => f.order).map((f) => ({ id: f.id, got: { ...f.order!.got }, work: f.order!.work })),
      slots: this.slots.toJSON(), losses: this.losses,
      // the wreck: where it lies and what is already stripped (a resumed region rebuilds it without those pieces)
      wreck: (() => { const w = this.salvage.wreck; return w ? { skid: w.skid, taken: w.takenIds() } : null; })(),
      fab: this.fab.toJSON(),
      inv: f.inventory ? Object.fromEntries(Object.entries(f.inventory).filter(([, n]) => n > 0)) : {},
    };
  }
  save() { try { localStorage.setItem(this.saveKey, JSON.stringify(this.snapshot())); this.savedAt = { sol: this.sol, t: this.g.world.time }; } catch { /* storage off */ } }
  savedAt: { sol: number; t: number } | null = null;
  loadSave(): ReturnType<Colony['snapshot']> | null { try { const s = localStorage.getItem(this.saveKey); return s ? JSON.parse(s) : null; } catch { return null; } }
  private restore(d: unknown) {
    const s = d as Partial<ReturnType<Colony['snapshot']>> & { v?: number; crew?: unknown } as ReturnType<Colony['snapshot']>; if (!s || (s.v !== 1 && s.v !== 2)) return;
    this.vitals.load(s.vitals); this.pod.hp = s.podHp; this.sol = s.sol ?? 1; this.losses = s.losses ?? 0;
    if (s.braced) { this.pod.braced = true; this.pod.maxHp = 2400 * 1.6; this.addBrace(); }
    if (s.boom) this.addBoom();
    for (const a of this.arms.slice()) { a.dispose(); } this.arms.length = 0;
    for (const a of s.arms) { const arm = this.addArm(a.kind, a.i); if (arm) arm.hp = a.hp; }
    // a carrier saved with lumps in its grab tips them into the hold on the way back in (nothing is lost)
    for (const d0 of s.drones) { const d = this.addDrone(d0.kind); d.hp = d0.hp; d.battery = d0.battery; const L = (d0 as { load?: { item: string; n: number } }).load; if (L && L.n > 0) this.stock.put(L.item, L.n, this.pod.x, this.pod.z); }
    for (const st of s.structures) {
      const x = this.addStructure(st.kind, st.x, st.z, st.progress >= 1); x.hp = st.hp; x.progress = st.progress; x.mode = st.mode;
      const od = (st as { order?: { got: Order['got']; work: number } }).order;
      if (od && st.progress < 1) x.order = this.orderFor(x.cat, st.x, st.z, () => { x.order = null; x.progress = 1; }, undefined, od);
    }
    for (const f of (s as { fits?: { id: CatId; got: Order['got']; work: number }[] }).fits ?? []) if (CATALOG[f.id]) this.startFit(f.id, { got: f.got, work: f.work });
    this.slots.load(s.slots);
    // the wreck (a resumed region skips the crash site: lay the debris again without the stripped pieces)
    if (s.wreck?.skid) {
      const w = wreckIn(this.g.world.scene), taken = new Set(s.wreck.taken ?? []);
      if (w) { for (const p of w.pieces) if (taken.has(p.id)) w.remove(p); }
      else { const R = this.g.region, k = s.wreck.skid, gy = (x: number, z: number) => R.groundSmooth(clamp(x, 0.5, R.N - 0.5), clamp(z, 0.5, R.N - 0.5)); try { crashDebris(this.g.world.scene, k.x, k.z, k.dirX, k.dirZ, gy, k.seed, { taken: [...taken] }); } catch (e) { console.warn('wreck restore', e); } }
    }
    if (s.fab) this.fab.load(s.fab);
    const f = this.g.factory as unknown as { inventory?: Record<string, number> };
    if (f.inventory) { for (const k of Object.keys(f.inventory)) f.inventory[k] = 0; for (const [k, n] of Object.entries(s.inv ?? {})) if (ITEMS[k]) f.inventory[k] = n; }
    if (typeof s.day === 'number') this.g.world.day = s.day;
    this.savedAt = { sol: this.sol, t: s.t };
  }

  // ------------------------------------------------------------------ the living vignette of the selection
  readonly vcam = new THREE.PerspectiveCamera(30, 336 / 236, 0.1, 200);
  private vT = 0;
  /** what the selection panel's live close-up looks at, and the parts its callouts point to */
  vignetteFocus(): { pos: THREE.Vector3; r: number; anchors: { p: THREE.Vector3; text: string; warn?: boolean }[] } | null {
    const s = this.sel; if (!s) return null;
    const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), pct = (v: number) => `${Math.round(v * 100)}%`;
    if (s.kind === 'pod') { const p = this.pod, v = this.vitals; return { pos: P(p.x, p.y + 3.2, p.z), r: 5.2, anchors: [
      { p: this.pod.toWorld(P(0, 2.4, 2.7)), text: `HULL ${pct(p.hp / p.maxHp)}`, warn: p.hp < p.maxHp * 0.45 },
      { p: this.pod.toWorld(P(2.0, 3.15, 1.9)), text: `ARMS ${this.arms.length}/6` },
      { p: this.pod.toWorld(P(3.05, 1.95, 0.2)), text: `O2 ${Math.round(v.o2)}%`, warn: v.o2 < 35 },
      { p: this.pod.toWorld(this.pod.model.door.clone()), text: this.fab.cur ? `FAB ${pct(this.fab.progress)}` : 'FABRICATOR', warn: !!this.fab.stuck }] }; }
    if (s.kind === 'arm') { const a = s.ref, tip = a.tip(), piv = a.pivot(); return { pos: piv.clone().lerp(tip, 0.45), r: 3.6, anchors: [
      { p: tip, text: a.kind === 'cannon' ? `RANGE ${Math.round(a.reach)}M` : `REACH ${a.reach.toFixed(1)}M` },
      { p: piv, text: `LV ${a.level}` },
      { p: a.root.getWorldPosition(new THREE.Vector3()), text: `HP ${pct(a.hp / a.maxHp)}`, warn: a.hp < a.maxHp * 0.4 }] }; }
    if (s.kind === 'drone') { const d = s.ref; return { pos: P(d.x, d.y, d.z), r: 1.5, anchors: [
      { p: P(d.x, d.y + 0.15, d.z), text: `BATT ${pct(d.battery / d.def.battery)}`, warn: d.battery < 30 },
      { p: P(d.x, d.y + 0.5, d.z), text: d.signal() >= 1 ? 'SIGNAL OK' : 'SIGNAL WEAK', warn: d.signal() < 1 },
      { p: d.tip(), text: d.kind === 'scout' ? 'SCANNER' : d.kind === 'carrier' ? (d.carrying || d.cargo ? 'HOOKED' : 'WINCH') : 'TORCH' }] }; }
    if (s.kind === 'crew') { const t = s.ref, back = P(t.x - Math.sin(t.yaw) * 0.3, t.y + 1.3, t.z - Math.cos(t.yaw) * 0.3); return { pos: P(t.x, t.y + 1.05, t.z), r: 1.35, anchors: [
      { p: back, text: `SUIT ${Math.round(t.suit)}`, warn: t.suit < 30 },
      { p: P(t.x, t.y + 1.15, t.z), text: `HP ${Math.round(t.hp)}`, warn: t.hp < 50 },
      { p: P(t.x, t.y + 1.75, t.z), text: t.jobLabel.slice(0, 14) }] }; }
    if (s.kind === 'struct') { const st = s.ref; return { pos: P(st.x, st.y + st.height * 0.5, st.z), r: st.height * 0.62, anchors: [
      { p: P(st.x, st.y + st.height * 0.9, st.z), text: st.done ? (st.kind === 'gravpole' ? `FIELD ${st.mode.toUpperCase()}` : 'ONLINE') : `BUILT ${pct(st.progress)}` },
      { p: P(st.x, st.y + 0.3, st.z), text: `HP ${pct(st.hp / st.maxHp)}`, warn: st.hp < st.maxHp * 0.4 }] }; }
    if (s.kind === 'creature') { const c = s.ref; return { pos: P(c.x, c.y + c.size * 0.5, c.z), r: Math.max(0.8, c.size * 1.2), anchors: [
      { p: P(c.x, c.y + c.size * 0.9, c.z), text: c.dead ? 'DEAD' : c.mind.toUpperCase() },
      { p: P(c.x, c.y + c.size * 0.4, c.z), text: `HP ${pct(c.hp / c.maxHp)}`, warn: c.hp < c.maxHp * 0.4 }] }; }
    return null;
  }
  /** render the world, close up on the selection, into a rectangle of the screen (css px), after the main frame */
  renderVignette(renderer: THREE.WebGLRenderer, rect: { x: number; y: number; w: number; h: number }, dt: number) {
    const f = this.vignetteFocus(); if (!f) return null;
    this.vT += dt;
    const cam = this.vcam, yaw = this.vT * 0.3 + this.pod.yaw, pitch = 0.32, d = f.r / Math.tan((cam.fov * Math.PI) / 360) * 1.05;
    cam.aspect = rect.w / rect.h; cam.updateProjectionMatrix();
    cam.position.set(f.pos.x + Math.sin(yaw) * Math.cos(pitch) * d, f.pos.y + Math.sin(pitch) * d, f.pos.z + Math.cos(yaw) * Math.cos(pitch) * d);
    const gy = this.g.world.surfaceY(cam.position.x, cam.position.z) + 0.4; if (cam.position.y < gy) cam.position.y = gy;
    cam.lookAt(f.pos); cam.updateMatrixWorld();
    const H = renderer.domElement.clientHeight || innerHeight;
    const prevAuto = renderer.autoClear, prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(null);
    renderer.setScissorTest(true); renderer.setScissor(rect.x, H - rect.y - rect.h, rect.w, rect.h); renderer.setViewport(rect.x, H - rect.y - rect.h, rect.w, rect.h);
    renderer.autoClear = false; renderer.setClearColor(0xc1b59b, 1); renderer.clear(true, true, false);
    try { renderer.render(this.g.world.scene, cam); } catch (e) { console.error('vignette', e); }
    renderer.setScissorTest(false); renderer.setViewport(0, 0, renderer.domElement.clientWidth || innerWidth, H); renderer.autoClear = prevAuto; renderer.setRenderTarget(prevTarget);
    return f;
  }

  /** QA and screenshots: finish every fitting now; 'full' also bolts on one of everything (V9: it stocks nothing) */
  qa(what: 'finish' | 'full' | 'upgrader' = 'finish') {
    if (what === 'full') {
      for (const k of ['grabber', 'drill', 'welder', 'cannon', 'gravity'] as ArmKind[]) if (!this.arms.some((a) => a.kind === k)) this.addArm(k);
      for (const k of ['scout', 'carrier', 'repair'] as DroneKind[]) if (!this.drones.some((d) => d.kind === k)) this.addDrone(k);
      const p = this.pod, a = p.yaw;
      const spots: [StructKind, number, number][] = [['gravpole', a + 1.2, 13], ['relay', a + 2.4, 18], ['lamp', a + 0.5, 9], ['lamp', a - 0.6, 9.5], ['sensor', a - 1.6, 12]];
      for (const [k, an, r] of spots) { const x = p.x + Math.sin(an) * r, z = p.z + Math.cos(an) * r; if (!this.placeWhy(x, z)) this.addStructure(k, x, z, true); }
    }
    if (what === 'upgrader') this.slots.setUpgrader({ ready: () => true, name: 'UPGRADER' });
    for (const f of this.fitting.splice(0)) { if (f.order) this.sites?.cancelOrder(f.order, false); this.finishFit(f); }
  }

  // ------------------------------------------------------------------ the frame
  /** dt: real seconds (camera, servos, UI); simDt: game seconds (0 while paused) */
  update(dt: number, simDt: number) {
    const g = this.g, inp = g.input;
    this.useCd = Math.max(0, this.useCd - dt);
    // the pod: hull damage on the model, beacons, the core building's hit points follow the pod's
    const core = g.veyr.core;
    if (core) { if (core.hp < (this as unknown as { coreHp?: number }).coreHp!) this.pod.damage(((this as unknown as { coreHp: number }).coreHp - core.hp)); core.hp = core.maxHp * (this.pod.hp / this.pod.maxHp); (this as unknown as { coreHp: number }).coreHp = core.hp; }
    const alarm = Object.values(this.vitals.levels).some((l) => l === 'crit') ? 1 : 0;
    this.pod.model.update(g.world.time, dt, { link: this.linkOpen, alarm, power: this.vitals.powerOk ? 1 : 0.15 });
    this.pod.model.setDamage(1 - this.pod.hp / this.pod.maxHp);
    if (simDt > 0 && this.pod.hp < this.pod.maxHp * 0.45 && Math.random() < simDt * 3) g.fx.burst(this.pod.x + (Math.random() - 0.5) * 3, this.pod.y + 3 + Math.random() * 2, this.pod.z + (Math.random() - 0.5) * 3, 2, 0x3a3836, { speed: 0.4, up: 1.6, size: 4, life: 1.8 });
    // the pointer on the ground (arm targets, placement)
    const gp = inp.overCanvas ? g.groundAt(inp.mx, inp.my) : null;
    this.target.ok = !!gp; if (gp) { this.target.x = gp.x; this.target.z = gp.z; this.target.y = gp.y; }
    const c = this.ctl;
    if (c.k === 'arm') {
      const a = c.arm;
      if (gp) { const p = a.clampReach(_v.set(gp.x, 0, gp.z)); p.y = g.world.surfaceY(p.x, p.z) + armWorkY(c.tool, a.working); a.target = (a.target ?? new THREE.Vector3()).copy(p); }
      if (a.working && simDt > 0) this.armWork(a, c.tool, simDt);
      if (a.hp <= 0) this.release(`${a.name} is down`);
    }
    if (c.k === 'drone') {
      const d = c.drone, kd = (k: string) => inp.down(k) || this.keysDown.has(k);
      d.input.x = (kd('d') || kd('ArrowRight') ? 1 : 0) - (kd('a') || kd('ArrowLeft') ? 1 : 0);
      d.input.z = (kd('s') || kd('ArrowDown') ? 1 : 0) - (kd('w') || kd('ArrowUp') ? 1 : 0);
      d.input.up = (kd('r') ? 1 : 0) - (kd('f') ? 1 : 0); d.input.boost = kd('Shift');
      if (gp) d.aimYaw = Math.atan2(gp.x - d.x, gp.z - d.z);
      // the camera: zoom and turn while steering (the RTS controls are off)
      const cam = g.cam; if (inp.wheel) cam.distGoal = clamp(cam.distGoal * Math.pow(1.13, inp.wheel), 6, 40);
      if (inp.down('q')) cam.yawGoal += 1.8 * dt; if (inp.down('e')) cam.yawGoal -= 1.8 * dt;
      if (d.working && simDt > 0 && c.tool === 'weld') { const p = d.tip(_v), t = this.weldTarget(p, 3); if (Math.random() < simDt * 14) vfx2d.play('spark', p.x, p.y, p.z, { scale: 0.2, ramp: 'glowTeal' as never, emit: 2, speed: 2.5, vel: [0, 1, 0], grav: 8 }); if (t) t.repair(simDt * 14 * d.level); }
    }
    if (c.k === 'cannon') this.cannon.update(dt, simDt);
    if (c.k === 'place') this.updateGhost(c.id, gp);
    // units
    for (const a of this.arms) a.update(dt, simDt);
    for (const d of this.drones) d.update(dt, simDt);
    for (const s of this.structures) s.update(dt, simDt);
    for (const t of this.teammates) t.update(dt, simDt);
    this.salvage.update(dt, simDt);
    this.fab.update(simDt); this.fabPanel.update(dt);
    // held things follow the grabber's tip
    for (const a of this.arms) if (a.holding) { const cr = a.holding, p = a.tip(_v); if (cr.dead && cr.digest <= 0) { a.holding = null; continue; } cr.x = p.x; cr.z = p.z; cr.y = g.world.surfaceY(cr.x, cr.z); cr.air = Math.max(0.1, p.y - cr.y - cr.size * 0.5); cr.stunT = Math.max(cr.stunT, 0.3); cr.mind = 'held'; }
    for (const l of this.lifted) if (l.by instanceof Arm && !(l.by.working && this.ctl.k === 'arm' && this.ctl.arm === l.by)) this.dropLifted(l.by);
    if (simDt > 0) {
      this.tickThrown(simDt);
      this.vitals.update(simDt);
      this.slots.update(simDt);
      // fittings follow their orders (the sites tick delivers and times them; finishFit runs from the order)
      for (const f of this.fitting) { const o = f.order, S = this.sites; if (!o || !S) continue; f.t = S.orderProgress(o) * f.total; if (f.ref) f.ref.hp = Math.max(1, f.ref.maxHp * S.orderWork(o) * 0.999); }
      for (let k = this.seedlings.length - 1; k >= 0; k--) { const s = this.seedlings[k]; s.t += simDt; const fl = g.world.flora; if (s.i >= fl.n || fl.bio[s.i] <= 0) { this.seedlings.splice(k, 1); continue; } fl.setGrow(s.i, Math.min(1, 0.08 + s.t / 90)); if (s.t >= 90) this.seedlings.splice(k, 1); }
      this.solT += simDt; const dayLen = (g as unknown as { climate?: { dayLength?: number } }).climate?.dayLength ?? 240; if (this.solT >= dayLen) { this.solT -= dayLen; this.sol++; this.alert(`SOL ${this.sol}`, 'info'); }
      this.saveT -= simDt; if (this.saveT <= 0 && !this.failed) { this.saveT = 60; this.save(); }
      // sensor masts and scouts keep the fog back; the colony's ground is seen
      const ex: [number, number, number][] = [];
      for (const s of this.structures) if (s.done) ex.push([s.x, s.z, s.kind === 'sensor' ? 28 : s.kind === 'relay' ? 10 : 7]);
      for (const d of this.drones) if (!d.docked) ex.push([d.x, d.z, d.kind === 'scout' ? 16 : 10]);
      for (const t of this.teammates) if (t.alive) ex.push([t.x, t.z, 9]);
      ex.push([this.pod.x, this.pod.z, this.boom ? 36 : 22]);
      (g.vision as unknown as { extra: [number, number, number][] }).extra = ex;
    }
    // hover (10 Hz): the pod, units and crew light up under the pointer
    this.hoverT -= dt;
    if (this.hoverT <= 0 && this.ctl.k === 'rts') {
      this.hoverT = 0.1;
      const prev = this.selFlag(this.hover); if (prev && prev.value === 5) prev.value = 1;
      this.hover = inp.overCanvas ? this.pick(inp.mx, inp.my) : null;
      const f = this.selFlag(this.hover); if (f && f.value === 1) f.value = 5;
    }
    this.cannon.tickShells(simDt);
  }
  private tickThrown(dt: number) {
    const g = this.g;
    for (let i = this.thrown.length - 1; i >= 0; i--) {
      const t = this.thrown[i], c = t.c;
      t.vy -= 14 * dt; c.x = clamp(c.x + t.vx * dt, 1, g.region.N - 1); c.z = clamp(c.z + t.vz * dt, 1, g.region.N - 1); t.h += t.vy * dt;
      c.y = g.world.surfaceY(c.x, c.z); c.air = Math.max(0, t.h - c.y); c.stunT = Math.max(c.stunT, 0.4);
      if (t.h <= c.y) {
        const v = Math.hypot(t.vx, t.vy, t.vz); c.air = 0; this.thrown.splice(i, 1);
        if (v > 4) { g.world.damage(c, v * 2.2, null); vfx2d.play('dust', c.x, c.y, c.z, { scale: 0.8 + c.size * 0.4 }); sfx('hit', Math.max(0.6, c.size), 0.6); g.cam.shake(0.1, 0.2); }
        if (!c.dead) { c.mind = 'flee'; c.fleeT = 3; }
      }
    }
  }
  private updateGhost(id: CatId, gp: THREE.Vector3 | null) {
    const e = CATALOG[id];
    if (!this.ghost || this.ghostId !== id) {
      this.ghost?.removeFromParent();
      const s = new Structure(this, e.struct!, 0, 0, true); s.root.removeFromParent();
      s.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material) { const mm = (m.material as THREE.Material).clone() as THREE.MeshStandardMaterial; mm.transparent = true; mm.opacity = 0.55; mm.depthWrite = false; gbuf(mm, 0); m.material = mm; m.castShadow = false; } });
      this.ghost = s.root; this.ghostId = id; this.ghost.userData.sel = undefined; this.g.world.scene.add(this.ghost);
    }
    if (!gp) { this.ghost.visible = false; return; }
    this.ghost.visible = true; this.ghost.position.set(gp.x, this.g.region.heightAt(gp.x, gp.z), gp.z);
    const ok = !this.placeWhy(gp.x, gp.z);
    this.ghost.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const mm = m.material as THREE.MeshStandardMaterial; if (mm.emissive) { mm.emissive.set(ok ? 0x2a6a3a : 0x8a2018); mm.emissiveIntensity = 0.8; } } });
  }
  dispose() {
    removeEventListener('keyup', this.onKeyUp);
    this.fail$.dispose(); this.cannon.dispose(); this.salvage.dispose(); this.fab.dispose(); this.fabPanel.dispose();
    if (GOLEM_REF.g === (this.podTarget as never)) GOLEM_REF.g = null;
    if ((window as unknown as { __colony?: Colony }).__colony === this) (window as unknown as { __colony?: Colony }).__colony = undefined;
  }
}
export { ARM_DEF };
