// BEASTS: rogue episodes (V9 2.4). When the meter reaches 100 (beast.ts tick emits 'rogue' with the episode's length,
// 45-90 s) the beast's job decides what it does; at the end it is spent (catharsis 30, 4 min immune, stress.ts).
// A generic framework: each kind has start / tick / end over the beast's runtime (ranch.ts Rt). R2 has the first two:
//   foul     DUNGBULL: it fouls its room. The room's cleanliness drops to nothing (rooms use.dirt = 1, its score falls),
//            dung and flies fill it and every machine in it runs at -50% until the pod's drone cleans it
//            (robot/lead.ts 'clean'). FBuildings ask slow(b) (beasts/system.ts patches the factory's machine step).
//   berserk  BULWARK: it charges the nearest beast, or the robot's pod, for the episode: a red pulse round the screen,
//            the alarm, blows that hurt.
// The rest (stampede, wreck, undermine, squeal, web, burst, eatCrates, hunt) come in R5; until then they run the
// generic episode: the beast stops work and storms round its pen, the job's rogue line over its head.
import * as THREE from 'three';
import { FlySwarm } from '../life/anatomy/flies';
import type { Creature } from '../game/creature';
import type { FBuilding } from '../factory/factory';
import { sfx } from '../audio/audio';
import { toast } from '../ui/kit';
import { floatText } from '../ui/floatText';
import { JOB, type RogueKind } from './jobs';
import { hurt as hurtBeast } from './beast';
import type { Ranch, Rt } from './ranch';
import type { Room } from '../rooms/rooms';
import { boundsOf } from '../rooms/grid';

export interface RogueRun { rt: Rt; kind: RogueKind; t: number; dur: number; room: number | null; target: number; hitT: number; fxT: number }
interface RogueDef {
  label: string;
  start(R: RogueRuns, run: RogueRun): void;
  tick(R: RogueRuns, run: RogueRun, dt: number): void;
  end(R: RogueRuns, run: RogueRun): void;
}
/** a fouled room: dung piles and flies until the drone has cleaned it */
interface Foul { room: number; at: number; piles: THREE.Object3D; fxT: number; noteT: number; cleaning: boolean; flies?: FlySwarm }

const BROWN = 0x5a3f22, STINK = 0x8a9a3a;
let VIG: HTMLDivElement | null = null;
function vignette(on: boolean) {
  if (typeof document === 'undefined') return;
  if (on && !VIG) {
    if (!document.getElementById('rogue-css')) {
      const st = document.createElement('style'); st.id = 'rogue-css';
      st.textContent = '.rogue-vig{position:fixed;inset:0;pointer-events:none;z-index:40;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 52%,rgba(150,10,6,.55) 100%);animation:rogue-pulse 0.9s steps(4) infinite}@keyframes rogue-pulse{0%,100%{opacity:.35}50%{opacity:1}}';
      document.head.append(st);
    }
    VIG = document.createElement('div'); VIG.className = 'rogue-vig'; document.body.append(VIG);
  } else if (!on && VIG) { VIG.remove(); VIG = null; }
}

const generic = (word: string): RogueDef => ({
  label: word,
  start(R, run) { const c = run.rt.c; if (c) { R.ranch.pop(c, word, 'warn'); R.ranch.emote(c, 7, 6); } },
  tick(R, run, dt) {
    const c = run.rt.c; if (!c) return;
    run.fxT -= dt;
    if (run.fxT <= 0) { run.fxT = 2.2; const [x, z] = R.spot(run); R.ranch.run(c, x, z, 0.8); R.ranch.emote(c, 7, 2.4); }
  },
  end() { /* calm */ },
});

const DEF: Partial<Record<RogueKind, RogueDef>> = {
  foul: {
    label: 'FOULS ITS ROOM',
    start(R, run) {
      const c = run.rt.c!, room = R.roomFor(run);
      if (room) R.foul(room);
      R.ranch.pop(c, 'FOULS THE ROOM', 'warn');
      sfx('squelch', 1.4, 0.9);
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      run.fxT -= dt;
      if (run.fxT <= 0) {
        run.fxT = 1.6;
        const [x, z] = R.spot(run); R.ranch.run(c, x, z, 0.8);
        R.ranch.emote(c, 7, 2);
        // a fresh heap behind it
        const bx = c.x - Math.sin(c.yaw) * c.radius, bz = c.z - Math.cos(c.yaw) * c.radius;
        R.ranch.g.fx.burst(bx, c.y + c.size * 0.25, bz, 10, BROWN, { speed: 0.7, up: 0.3, size: 3.4, life: 1.2, grav: 8 });
        const f = R.fouls.get(run.room ?? -1); if (f) R.pile(f, bx, bz);
        if (Math.random() < 0.4) sfx('squelch', 1.2, 0.5);
      }
    },
    end(R, run) { const room = R.roomFor(run); if (room) R.ranch.g.emit('beast-foul-done' as never, { room: room.id } as never); },
  },
  berserk: {
    label: 'BERSERK',
    start(R, run) {
      const c = run.rt.c!;
      run.target = R.victim(run);
      vignette(true);
      sfx('spawn-alarm', 1, 0.9); sfx('roar', c.size, 1);
      R.ranch.pop(c, 'BERSERK', 'warn');
      R.ranch.g.fx.burst(c.x, c.y + c.size, c.z, 16, 0xff3020, { glow: true, speed: 2, up: 1.6, size: 2.4, life: 0.7 });
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      const g = R.ranch.g;
      run.hitT -= dt;
      let tx: number, tz: number, reach: number, vict: Creature | null = null;
      if (run.target > 0) {
        vict = g.world.get(run.target) ?? null;
        if (!vict || vict.dead) { run.target = R.victim(run); return; }
        tx = vict.x; tz = vict.z; reach = c.radius + vict.radius + 0.5;
      } else { const pod = g.colony?.pod; if (!pod) return; tx = pod.x; tz = pod.z; reach = c.radius + 2.6; }
      const d = Math.hypot(c.x - tx, c.z - tz);
      if (d > reach) { R.ranch.run(c, tx, tz, reach * 0.8); return; }
      R.ranch.face(c, tx, tz); c.mind = 'idle'; c.order = null;
      if (run.hitT > 0) return;
      run.hitT = 1.3;
      c.atkAnim = 0;
      sfx('hit', c.size, 0.9);
      const hx = (c.x + tx) / 2, hz = (c.z + tz) / 2;
      if (vict) {
        vict.hp -= 6; vict.fx.flash.value = 1; vict.fx.flashCol.value.setRGB(1, 0.3, 0.25);
        const vr = R.ranch.of(vict);
        if (vr) { for (const e of hurtBeast(vr.b, 8, 'fight', R.ranch.now)) if (e.k === 'died') R.ranch.g.emit('beast-died' as never, { id: vr.b.id } as never); vr.b.stress.v = Math.min(100, vr.b.stress.v + 6); R.ranch.pop(vict, '-8', 'warn'); }
        // knocked back
        const k = 0.6 / Math.max(0.5, d); vict.x += (vict.x - c.x) * k; vict.z += (vict.z - c.z) * k;
        if (vict.hp <= 0) g.world.kill(vict, c);
        g.fx.burst(hx, vict.y + vict.size * 0.4, hz, 10, 0xa82a2a, { speed: 2, up: 1.2, size: 2.4, life: 0.6, grav: 6 });
      } else {
        g.fx.spray(hx, c.y + c.size * 0.4, hz, c.x - tx, 0.5, c.z - tz, 14, 0xffc860, { glow: true, speed: 4, size: 1.6, life: 0.45, grav: 9, cone: 0.8 });
        sfx('crack', 1, 0.7);
      }
    },
    end() { vignette(false); },
  },
};
const WORD: Partial<Record<RogueKind, string>> = { stampede: 'STAMPEDE', wreck: 'WRECKER', undermine: 'UNDERMINES', squeal: 'PANIC SQUEAL', web: 'WEBS THE DOOR', burst: 'BURSTS OUT', eatCrates: 'EATS THE CRATES', hunt: 'HUNTS THE HERD' };
const defOf = (k: RogueKind): RogueDef => DEF[k] ?? generic(WORD[k] ?? 'ROGUE');

export class RogueRuns {
  readonly runs = new Map<number, RogueRun>();
  readonly fouls = new Map<number, Foul>();
  constructor(readonly ranch: Ranch) {}
  /** the kind a beast's episode takes: its job's (no job: a generic rampage, the hauler's stampede) */
  kindOf(rt: Rt): RogueKind { const j = rt.b.jobs[0]; return j ? JOB[j].rogue.kind : 'stampede'; }
  start(rt: Rt, dur: number) {
    const c = rt.c; if (!c) return;
    const kind = this.kindOf(rt), room = this.ranch.roomOf(rt) ?? this.ranch.roomAt(c.x, c.z);
    const run: RogueRun = { rt, kind, t: 0, dur, room: room?.id ?? null, target: 0, hitT: 0.6, fxT: 0 };
    this.runs.set(rt.b.id, run);
    this.ranch.setAct(rt, 'rogue');
    rt.op = null; rt.sampler = null;
    defOf(kind).start(this, run);
    const j = rt.b.jobs[0];
    toast(`<b>${rt.b.name}</b> goes rogue: ${j ? JOB[j].rogue.text : 'it storms round its pen'} (${Math.round(dur)} s)`, 'warn', 5000);
    this.ranch.note(`${rt.b.name} went rogue (${defOf(kind).label.toLowerCase()})`);
    this.ranch.emit('beast-rogue', { id: rt.b.id, kind, dur });
  }
  end(rt: Rt) {
    const run = this.runs.get(rt.b.id); if (!run) return;
    this.runs.delete(rt.b.id);
    defOf(run.kind).end(this, run);
    this.ranch.setAct(rt, 'idle');
    if (rt.c) { rt.c.order = null; rt.c.mind = 'idle'; this.ranch.pop(rt.c, 'SPENT', 'info'); this.ranch.emote(rt.c, 6, 4); }
    this.ranch.note(`${rt.b.name} is spent`);
    this.ranch.emit('beast-rogue-end', { id: rt.b.id });
  }
  update(dt: number) {
    for (const run of [...this.runs.values()]) {
      run.t += dt;
      if (run.rt.b.dead || !run.rt.c || run.rt.c.dead) { this.runs.delete(run.rt.b.id); defOf(run.kind).end(this, run); continue; }
      defOf(run.kind).tick(this, run, dt);
    }
    if (![...this.runs.values()].some((r) => r.kind === 'berserk')) vignette(false);
    // fouled rooms: flies, the stink and the machines' -50%
    for (const f of this.fouls.values()) {
      const r = this.roomById(f.room); if (!r) { this.unfoul(f.room); continue; }
      r.use.dirt = 1;
      f.fxT -= dt; f.noteT -= dt;
      const b = boundsOf(r.outline);
      // flies over the heaps (small sprites, life/anatomy/flies.ts)
      if (!f.flies) { f.flies = new FlySwarm(36); f.piles.add(f.flies.points); }
      f.flies.update(dt, f.piles.children.filter((o) => o !== f.flies!.points));
      if (f.fxT <= 0) {
        f.fxT = 0.35;
        const x = b.x0 + Math.random() * b.w, z = b.z0 + Math.random() * b.d, y = this.ranch.g.world.surfaceY(x, z);
        this.ranch.g.fx.burst(x, y + 0.2, z, 2, STINK, { speed: 0.3, up: 0.8, size: 3, life: 1.6, grav: -0.6 });
      }
      if (f.noteT <= 0) {
        f.noteT = 3;
        for (const m of this.machinesIn(r)) try { floatText(this.ranch.g, m.x, m.y + m.def.h + 0.6, m.z, '-50% FOULED', 'warn', { life: 2.6 }); } catch { /* none */ }
      }
    }
  }
  // ------------------------------------------------------------------ helpers the kinds use
  roomById(id: number): Room | null { return this.ranch.roomOf({ home: id } as Rt); }
  roomFor(run: RogueRun): Room | null { return run.room !== null ? this.roomById(run.room) : null; }
  /** a point to storm to: in its room, else near where it stands */
  spot(run: RogueRun): [number, number] {
    const r = this.roomFor(run); if (r) return this.ranch.spotIn(r);
    const c = run.rt.c!, a = Math.random() * Math.PI * 2; return [c.x + Math.cos(a) * 4, c.z + Math.sin(a) * 4];
  }
  /** the berserker's victim: the nearest other beast within 25 m, else the pod (0) */
  victim(run: RogueRun): number {
    const c = run.rt.c!; let best = 25, id = 0;
    for (const q of this.ranch.rt.values()) { if (q === run.rt || !q.c || q.c.dead || q.b.dead || q.act === 'gone') continue; const d = Math.hypot(q.c.x - c.x, q.c.z - c.z); if (d < best) { best = d; id = q.c.id; } }
    return id;
  }
  machinesIn(r: Room): FBuilding[] { const f = this.ranch.f; return f ? f.buildings.filter((b) => !b.dead && (b.def.station || b.def.extract) && r.contains(b.x, b.z)) : []; }
  /** the factory's speed multiplier for a machine (0.5 in a fouled room) */
  slow(b: FBuilding): number {
    if (!this.fouls.size) return 1;
    for (const f of this.fouls.values()) { const r = this.roomById(f.room); if (r && r.contains(b.x, b.z)) return 0.5; }
    return 1;
  }
  isFouled(roomId: number) { return this.fouls.has(roomId); }
  foul(r: Room) {
    if (this.fouls.has(r.id)) return;
    const piles = new THREE.Group(); piles.name = 'dung';
    this.ranch.g.world.scene.add(piles);
    const f: Foul = { room: r.id, at: this.ranch.now, piles, fxT: 0, noteT: 0, cleaning: false };
    this.fouls.set(r.id, f);
    r.use.dirt = 1;
    const b = boundsOf(r.outline);
    for (let i = 0; i < 7; i++) this.pile(f, b.x0 + 0.8 + Math.random() * (b.w - 1.6), b.z0 + 0.8 + Math.random() * (b.d - 1.6));
    const n = this.machinesIn(r).length;
    toast(`The <b>${r.label()}</b> is fouled: ${n ? `${n} machine${n > 1 ? 's' : ''} at -50%` : 'its comfort falls'} until the drone cleans it`, 'warn', 4600);
    this.ranch.emit('room-fouled', { room: r.id });
    // the pod's drone is sent to clean it when the episode is over (robot/lead.ts)
    this.ranch.g.emit('beast-clean' as never, { room: r.id } as never);
  }
  /** a dung heap: three lumps, pixel-brown, flattened (a stand-in until the art-bio Blender decal, same node name) */
  pile(f: Foul, x: number, z: number) {
    if (f.piles.children.length > 40) return;
    const y = this.ranch.g.world.surfaceY(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.random() * 6;
    const mat = new THREE.MeshLambertMaterial({ color: 0x4a3018, flatShading: true });
    const hi = new THREE.MeshLambertMaterial({ color: 0x6a4a26, flatShading: true });
    for (let k = 0; k < 3; k++) {
      const geo = new THREE.IcosahedronGeometry(0.16 - k * 0.035, 0);
      const p = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 + Math.sin(i * 7.1) * 0.15), p.getY(i) * 0.62, p.getZ(i) * (1 + Math.cos(i * 3.3) * 0.15));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, k === 2 ? hi : mat); m.position.set(Math.sin(k * 2) * 0.05, 0.05 + k * 0.08, Math.cos(k * 2) * 0.05);
      m.castShadow = true; g.add(m);
    }
    f.piles.add(g);
  }
  /** the drone has cleaned the room (robot/lead.ts) */
  unfoul(roomId: number) {
    const f = this.fouls.get(roomId); if (!f) return;
    f.piles.parent?.remove(f.piles);
    f.piles.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    f.flies?.dispose();
    this.fouls.delete(roomId);
    const r = this.roomById(roomId); if (r) { r.use.dirt = 0; toast(`The <b>${r.label()}</b> is clean: its machines are back to full speed`, 'good', 3200); }
    this.ranch.emit('room-cleaned', { room: roomId });
  }
}
