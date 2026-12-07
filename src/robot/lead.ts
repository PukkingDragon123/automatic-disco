// THE LEAD (V9 2.3): the robot brings a caught beast home. Unit 07 cannot walk, so the pod's carrier drone does it:
// it flies out to the Cage Trap, lowers its winch line and clips it to the beast's collar, lifts the drop door and
// walks it to a pen at the beast's own pace (the drone hovers two metres ahead, the line slack between them; a
// beast that stops is waited for). In the pen the line is unclipped and the drone flies home. A fouled room (a
// Dungbull's episode, beasts/rogue.ts) is cleaned the same way: once the episode is over a drone hovers over the
// room and hoses it down (8 s), and its machines are back to full speed.
// The drone flies with a fodder sack on its hook and the lead pole on its line (art-bio's props, models/props9.ts:
// the noose anchor on the collar, the sack by its 'grab').
// Queue: lead.lead(beastId) (beasts/ranch.ts asks on every catch), lead.clean(roomId). No drone free, or no drone at
// all: the beast walks itself to the pen after a wait, and the room is cleaned by hand after a longer one (the loop
// never stalls on the drones).
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Drone } from '../colony/drones';
import type { Ranch, Rt } from '../beasts/ranch';
import type { Room } from '../rooms/rooms';
import { boundsOf } from '../rooms/grid';
import { sfx } from '../audio/audio';
import { toast } from '../ui/kit';
import { placeProp, propAnchor, preloadProps } from '../models/props9';

type Task =
  | { k: 'lead'; id: number; phase: 'fly' | 'clip' | 'walk'; t: number; drone: Drone | null; room: number | null; warned?: boolean }
  | { k: 'clean'; room: number; phase: 'wait' | 'fly' | 'hose'; t: number; drone: Drone | null };

const CLIP_S = 2.5, HOSE_S = 8, SELF_LEAD_S = 25, SELF_CLEAN_S = 90;

export class Lead {
  tasks: Task[] = [];
  private rope: THREE.Line;
  private ropePts = new Float32Array(13 * 3);
  /** art-bio's props (models/props9.ts): the lead pole whose noose goes over the beast's neck, hung from the winch
   *  line by its grip, and a fodder sack on the hook (the lure it follows home) */
  private pole: THREE.Group | null; private sack: THREE.Group | null;
  constructor(readonly g: Game, readonly ranch: Ranch) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.ropePts, 3));
    this.rope = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x6a5232 }));
    this.rope.frustumCulled = false; this.rope.visible = false; this.rope.name = 'lead-rope';
    g.world.scene.add(this.rope);
    void preloadProps(['lead_pole', 'fodder_sack']);
    this.pole = placeProp(g.world.scene, 'lead_pole'); this.sack = placeProp(g.world.scene, 'fodder_sack');
    for (const p of [this.pole, this.sack]) if (p) p.visible = false;
  }
  lead(id: number) { if (!this.tasks.some((t) => t.k === 'lead' && t.id === id)) this.tasks.push({ k: 'lead', id, phase: 'fly', t: 0, drone: null, room: null }); }
  clean(room: number) { if (!this.tasks.some((t) => t.k === 'clean' && t.room === room)) this.tasks.push({ k: 'clean', room, phase: 'wait', t: 0, drone: null }); }
  /** a free drone of the pod (a carrier for a lead; any for the hose) */
  private drone(kinds: string[]): Drone | null {
    const ds = this.g.colony?.drones ?? [];
    const busy = new Set(this.tasks.map((t) => t.drone).filter(Boolean));
    return ds.find((d) => kinds.includes(d.kind) && !busy.has(d) && !d.steering && !d.limping && d.battery > 25 && !d.carrying && !d.cargo && !d.load && (!d.order || d.order.k === 'return')) ?? null;
  }
  private release(d: Drone | null) { if (d && !d.steering) d.order = { k: 'return' }; }
  update(dt: number) {
    if (dt <= 0) { this.drawRope(null); return; }
    let roped: { d: Drone; rt: Rt; walk: boolean } | null = null;
    for (const t of [...this.tasks]) {
      t.t += dt;
      const done = t.k === 'lead' ? this.stepLead(t, dt) : this.stepClean(t, dt);
      if (done) { this.release(t.drone); this.tasks.splice(this.tasks.indexOf(t), 1); continue; }
      if (t.k === 'lead' && t.drone) { const rt = this.ranch.rtOf(t.id); if (rt) roped = { d: t.drone, rt, walk: t.phase === 'walk' }; }
    }
    this.drawRope(roped);
  }
  private stepLead(t: Extract<Task, { k: 'lead' }>, dt: number): boolean {
    const rt = this.ranch.rtOf(t.id), c = rt?.c;
    if (!rt || !c || c.dead || rt.b.dead || rt.act === 'gone' || rt.act === 'rogue') return true;
    // where it goes: a pen with room (none yet: it waits in the cage, the player is told once)
    let room: Room | null = t.room !== null ? this.ranch.roomOf({ home: t.room } as Rt) : null;
    if (!room) { room = this.ranch.pickPen(c.x, c.z); t.room = room?.id ?? null; }
    if (!room) {
      if (!t.warned) { t.warned = true; toast(`<b>${rt.b.name}</b> waits in the cage: build a <b>Pen</b> (a room with a trough and a straw bed) and the drone will lead it there`, 'info', 5200); }
      t.t = 0; return false;
    }
    const [px, pz] = this.ranch.spotIn(room);
    if (!t.drone) t.drone = this.drone(['carrier']) ?? this.drone(['repair', 'scout']);
    const d = t.drone;
    if (!d) {
      // no drone: after a wait the beast is turned out of the cage and walks to the pen on its own
      if (t.t > SELF_LEAD_S) { this.ranch.takeFromCage(rt); if (this.ranch.run(c, px, pz, 0.8) || room.contains(c.x, c.z)) { this.ranch.settle(rt, room); return true; } }
      return false;
    }
    if (t.phase === 'fly') {
      d.order = { k: 'move', x: c.x, z: c.z };
      if (Math.hypot(d.x - c.x, d.z - c.z) < 1.2) { t.phase = 'clip'; t.t = 0; sfx('click', 1, 0.6); }
      return false;
    }
    if (t.phase === 'clip') {
      d.order = null; d.working = true;
      if (t.t > CLIP_S) {
        d.working = false; t.phase = 'walk'; t.t = 0;
        this.ranch.takeFromCage(rt);
        sfx('crack', 0.8, 0.5);
        this.g.fx.burst(c.x, c.y + 0.6, c.z, 8, 0x8a6a40, { speed: 1, up: 1, size: 2, life: 0.5, grav: 6 });
      }
      return false;
    }
    // walk: the drone two metres ahead along the line to the pen, the beast after it at its own pace
    const dx = px - c.x, dz = pz - c.z, dist = Math.hypot(dx, dz);
    if (room.contains(c.x, c.z) && dist < 2.5) {
      this.ranch.settle(rt, room);
      sfx('click', 1, 0.5);
      return true;
    }
    const ahead = Math.min(2.2, dist);
    d.order = { k: 'move', x: c.x + (dx / (dist || 1)) * ahead, z: c.z + (dz / (dist || 1)) * ahead };
    // it follows the hook (a slow trot), hanging back a little
    const hx = d.x, hz = d.z, gap = Math.hypot(hx - c.x, hz - c.z);
    if (gap > 1.2) this.ranch.walk(c, hx, hz, 0.9);
    if (t.t > 240) { this.ranch.settle(rt, room); c.x = px; c.z = pz; return true; }
    return false;
  }
  private stepClean(t: Extract<Task, { k: 'clean' }>, dt: number): boolean {
    const R = this.ranch.rogue;
    if (!R.isFouled(t.room)) return true;
    const room = R.roomById(t.room); if (!room) { R.unfoul(t.room); return true; }
    // the drone goes in once the episode in that room is over
    if (t.phase === 'wait') {
      if ([...R.runs.values()].some((r) => r.room === t.room)) { t.t = 0; return false; }
      t.drone = this.drone(['repair', 'carrier', 'scout']);
      if (t.drone) { t.phase = 'fly'; t.t = 0; }
      else if (t.t > SELF_CLEAN_S) { R.unfoul(t.room); return true; }
      return false;
    }
    const d = t.drone!, b = boundsOf(room.outline);
    if (t.phase === 'fly') {
      d.order = { k: 'move', x: b.cx, z: b.cz };
      if (Math.hypot(d.x - b.cx, d.z - b.cz) < 1) { t.phase = 'hose'; t.t = 0; sfx('pulse', 0.8, 0.5); }
      return false;
    }
    // hose: a sweep across the room, water spraying down
    d.working = true;
    const a = t.t * 1.4, sx = b.cx + Math.cos(a) * b.w * 0.3, sz = b.cz + Math.sin(a * 0.7) * b.d * 0.3;
    d.order = { k: 'move', x: sx, z: sz };
    if (Math.random() < dt * 30) this.g.fx.spray(d.x, d.y - 0.5, d.z, (Math.random() - 0.5) * 0.4, -1, (Math.random() - 0.5) * 0.4, 5, 0x8ac8e8, { speed: 5, cone: 0.35, size: 1.8, life: 0.5, grav: 6 });
    if (t.t > HOSE_S) { d.working = false; R.unfoul(t.room); sfx('done', 1, 0.6); return true; }
    return false;
  }
  /** the fodder sack on the hook (flying out, clipping and walking home); on the walk the winch line runs from the hook
   *  to the lead pole's grip and the pole's noose sits on the collar */
  private drawRope(r: { d: Drone; rt: Rt; walk: boolean } | null) {
    if (!r || !r.rt.c) { this.rope.visible = false; if (this.pole) this.pole.visible = false; if (this.sack) this.sack.visible = false; return; }
    const c = r.rt.c, d = r.d, a = new THREE.Vector3(d.x, d.y - 0.45, d.z);
    if (this.sack) {
      const gr = propAnchor('fodder_sack', 'grab') ?? [0, 0.6, 0];
      this.sack.position.set(a.x - gr[0], a.y - 0.08 - gr[1], a.z - gr[2]); const k = performance.now() / 1000; this.sack.rotation.set(Math.sin(k * 1.3) * 0.08, 0.5, Math.cos(k * 1.1) * 0.08); this.sack.visible = true;
    }
    if (!r.walk) { this.rope.visible = false; if (this.pole) this.pole.visible = false; return; }
    const collar = new THREE.Vector3(c.x + Math.sin(c.yaw) * c.radius * 0.7, c.y + c.size * 0.5, c.z + Math.cos(c.yaw) * c.radius * 0.7);
    // the pole: its noose on the collar, its grip back toward the hook (the pole's own length along the line)
    let b = collar;
    if (this.pole) {
      const no = propAnchor('lead_pole', 'noose') ?? [0, -0.23, 2.45], L = Math.hypot(no[1], no[2]);
      const u = a.clone().sub(collar), far = u.length(); u.normalize();
      const grip = far > L + 0.3 ? collar.clone().addScaledVector(u, L) : a.clone();
      this.pole.position.copy(grip); this.pole.lookAt(collar); this.pole.visible = true;
      b = grip;
    }
    const n = 13, len = a.distanceTo(b);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), sag = Math.sin(k * Math.PI) * Math.min(0.8, len * 0.12);
      this.ropePts[i * 3] = a.x + (b.x - a.x) * k; this.ropePts[i * 3 + 1] = a.y + (b.y - a.y) * k - sag; this.ropePts[i * 3 + 2] = a.z + (b.z - a.z) * k;
    }
    (this.rope.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.rope.visible = true;
  }
}
