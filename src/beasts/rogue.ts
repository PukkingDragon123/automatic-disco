// BEASTS: rogue episodes (V9 2.3-2.4). When the meter reaches 100 (beast.ts tick emits 'rogue' with the episode's
// length, 45-90 s) the beast's job decides what it does; at the end it is spent (catharsis 30, 4 min immune, stress.ts).
// Each kind has start / tick / end over the beast's runtime (ranch.ts Rt); every one is animated (the pace it storms
// at, its attacks, the rogue's red pulse, the fleece or crest raised), announced by the rogue card (ui/lab7/rogueCard.ts
// listens to beast-alert / beast-rogue / beast-rogue-end) and leans on the weird abilities the body carries
// (life/abilities: fired free, with their own recorded sounds and effects). The aggressive ones hit physically: a blow
// is damage, the gore layer's wound, a knock-back that throws a small body off its feet and a stagger (BEAST_HIT is
// the hook for the physics team's creature impulses; until it is set the fauna runtime's shove does it).
//   foul       DUNGBULL: fouls its room: the room's cleanliness drops to nothing, dung heaps and flies fill it and
//              every machine in it runs at -50% until the pod's drone hoses it (robot/lead.ts 'clean'); it coughs its
//              back moss's dreamspores at what comes near
//   wreck      FOURHAND: walks to the nearest machine and unbolts it (8 s of hammering and sparks): the machine comes
//              apart, its parts drop into the stores; it sprays the herd with its bombardier gland
//   stampede   LONGSTRIDE: drops its load and bolts at 1.7x, through the stores: each crate it hits is knocked over
//              (a third of its stacks spill into the pod's hold for the arms to sort); it tramples what is in its way,
//              stamps quake rings and lashes quills
//   undermine  BURROWSNOUT: digs under its room's wall (snout down, dirt flying): the wall metre loses 40% of its HP
//   squeal     PUFFRAM: puffs up and squeals (its recorded call): every beast within 15 m loses 15 mood (stress +15,
//              once an episode); at the height of it its fleece bursts off in a blast of wool and glue that knocks the
//              nearest flat (the fleece is lost), and it drops its tail
//   web        LOOMBACK: spins its room's door shut: a silk web across the opening; the beasts inside cannot get out to
//              work until the drone cuts it
//   burst      TANKFROG: rams its pen wall until a metre breaks out (physics shells: chunks fly), then wanders outside,
//              vomiting stomach oil at what comes near
//   eatCrates  GRAVELMAW: chews the plates out of the nearest crate (2 every 2.5 s); a few seconds later they come out
//              behind it as iron pellets; it squirts blood from its eyes at anything that comes close
//   berserk    BULWARK: charges the nearest beast, or the pod, for the episode: horn blows that hurt and throw, the red
//              vignette, the alarm
//   hunt       SNAPJACK: stalks the nearest penned grazer (crouched), runs it down and bites (blood, knock-back), its
//              cavitation snap stunning it
// No job: a generic rampage round its pen.
import * as THREE from 'three';
import { FlySwarm } from '../life/anatomy/flies';
import type { Creature } from '../game/creature';
import type { FBuilding } from '../factory/factory';
import type { ItemId } from '../factory/items';
import { ITEMS } from '../factory/items';
import { sfx } from '../audio/audio';
import { toast } from '../ui/kit';
import { floatText } from '../ui/floatText';
import { JOB, type RogueKind } from './jobs';
import { hurt as hurtBeast, body } from './beast';
import type { Ranch, Rt } from './ranch';
import type { Room } from '../rooms/rooms';
import { boundsOf } from '../rooms/grid';
import { SHELL_MATS } from '../rooms/materials';
import { faunaOf } from '../fauna/system';
import { physicsOf } from '../physics/system';
import { socketPos, ring, cloud, dust } from '../life/abilities/fx';
import { creatureCall } from '../juice/sounds';
import { kickDust } from '../juice/dust';
import { itemOr } from './furniture';

export interface RogueRun {
  rt: Rt; kind: RogueKind | 'generic'; t: number; dur: number; room: number | null; target: number; hitT: number; fxT: number;
  /** the kind's own state: a phase, a machine / wall metre / crate it works on, seconds of work, a one-off done */
  phase: string; at: number; work: number; done: boolean; abT: number; hit: Map<number, number>;
  /** what it did, counted (the end event carries it: the QA eval and the log read it) */
  acts: Record<string, number>;
  /** seconds on the way to its work (arrive) */
  walkT?: number;
}
interface RogueDef {
  label: string;
  start(R: RogueRuns, run: RogueRun): void;
  tick(R: RogueRuns, run: RogueRun, dt: number): void;
  end(R: RogueRuns, run: RogueRun): void;
}
/** a fouled room: dung piles and flies until the drone has cleaned it */
interface Foul { room: number; at: number; piles: THREE.Object3D; fxT: number; noteT: number; cleaning: boolean; flies?: FlySwarm }
/** a webbed door: the silk across it until the drone cuts it */
interface Web { room: number; seg: number; mesh: THREE.LineSegments; at: number }

/** the physics team's creature impulse (a blow's push at a point, N s): set it and the rogue blows use it; false when
 *  it did not take the creature (the fauna runtime's shove is used then) */
export const BEAST_HIT: { impulse: ((c: Creature, imp: { x: number; y: number; z: number }, at?: { x: number; y: number; z: number }) => boolean) | null } = { impulse: null };

const BROWN = 0x5a3f22, STINK = 0x8a9a3a, WOOL = 0xece6d8, SILK = 0xf4f6ff;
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
type FxC = { flare?: { value: number }; glow?: { value: number } };
const fxOf = (c: Creature) => c.fx as unknown as FxC & Creature['fx'];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

const generic = (word: string): RogueDef => ({
  label: word,
  start(R, run) { const c = run.rt.c; if (c) { R.ranch.pop(c, word, 'warn'); R.ranch.emote(c, 7, 6); creatureCall(c, R.vol(c)); } },
  tick(R, run, dt) {
    const c = run.rt.c; if (!c) return;
    run.fxT -= dt;
    if (run.fxT <= 0) { run.fxT = 2.2; const [x, z] = R.spot(run); R.ranch.run(c, x, z, 0.8); R.ranch.emote(c, 7, 2.4); R.kick(c); }
  },
  end() { /* calm */ },
});

const DEF: Record<RogueKind, RogueDef> = {
  // ---------------------------------------------------------------------------------------------- DUNGBULL
  foul: {
    label: 'FOULS ITS ROOM',
    start(R, run) {
      const c = run.rt.c!, room = R.roomFor(run);
      if (room) { R.foul(room); R.tally(run, 'room fouled'); }
      R.ranch.pop(c, 'FOULS THE ROOM', 'warn');
      sfx('squelch', 1.4, R.vol(c)); creatureCall(c, R.vol(c));
      run.abT = 4;
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      run.fxT -= dt; run.abT -= dt;
      if (run.fxT <= 0) {
        run.fxT = 1.6;
        const [x, z] = R.spot(run); R.ranch.run(c, x, z, 0.8);
        R.ranch.emote(c, 7, 2);
        // a fresh heap behind it
        const bx = c.x - Math.sin(c.yaw) * c.radius, bz = c.z - Math.cos(c.yaw) * c.radius;
        R.ranch.g.fx.dust(bx, c.y + c.size * 0.2, bz, 6, BROWN, { rx: 0.25, speed: 0.5, up: 0.25, size: 3.2, life: 1.2, grav: 0.4 });
        kickDust(R.ranch.g, bx, c.y + 0.05, bz, 5, { rx: 0.35, speed: 0.7, up: 0.3, size: 2.6, life: 0.8 });
        const f = R.fouls.get(run.room ?? -1); if (f) R.pile(f, bx, bz);
        if (Math.random() < 0.4) sfx('squelch', 1.2, R.vol(c) * 0.6);
      }
      // the moss on its back: a dreamspore cough at whatever comes near (the herd wanders off dazed)
      if (run.abT <= 0) { run.abT = 3; const o = R.nearest(c, 6); if (o && R.ab(c, 'dreamspore', o)) run.abT = 14; }
    },
    end(R, run) { const room = R.roomFor(run); if (room) R.ranch.g.emit('beast-foul-done' as never, { room: room.id } as never); },
  },
  // ---------------------------------------------------------------------------------------------- FOURHAND
  wreck: {
    label: 'WRECKER',
    start(R, run) {
      const c = run.rt.c!;
      const m = R.machineNear(run, 40);
      run.at = m?.id ?? 0; run.phase = m ? 'walk' : 'storm';
      R.ranch.pop(c, m ? `WRECKS THE ${m.def.name.toUpperCase()}` : 'WRECKER', 'warn');
      creatureCall(c, R.vol(c)); R.ranch.emote(c, 7, 6);
      // the bombardier gland on its rump: a scalding spray at the nearest beast as it sets off
      const o = R.nearest(c, 7); if (o) R.ab(c, 'bombardier', o);
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      R.red(c);
      const m = R.building(run.at);
      if (run.phase === 'storm' || !m) { generic('WRECKER').tick(R, run, dt); return; }
      const [x, z] = R.ranch.beside(m, c, run.rt.b.id);
      if (run.phase === 'walk') { if (R.arrive(run, c, x, z, 0.5, dt)) { run.phase = 'unbolt'; run.work = 0; } return; }
      // unbolting: four hands at the casing, hammering, sparks and bolts flying
      R.ranch.face(c, m.x, m.z); c.mind = 'idle'; c.order = null;
      run.work += dt; run.fxT -= dt;
      m.work = 1;
      if (run.fxT <= 0) {
        run.fxT = 0.55;
        c.atkAnim = 0;
        sfx(Math.random() < 0.5 ? 'clank' : 'hammer', 1, R.vol(c));
        const hx = (m.x + c.x) / 2, hz = (m.z + c.z) / 2, hy = m.y + Math.min(1.4, m.def.h * 0.6);
        R.ranch.g.fx.burst(hx, hy, hz, 10, 0xffc860, { glow: true, speed: 3.5, up: 2, size: 1.6, life: 0.4, grav: 9 });
        R.chips('metal', hx, hy, hz, 4, c.x - m.x, c.z - m.z);
      }
      if (run.work < 8) return;
      // it comes apart: the parts drop (into the stores, the deconstruct refund), the casing flies in pieces
      const name = m.def.name;
      R.chips('metal', m.x, m.y + 0.6, m.z, 30, 0, 0, 5);
      kickDust(R.ranch.g, m.x, m.y + 0.1, m.z, 18, { rx: 0.9, speed: 2.2, up: 1.1, size: 4, life: 1.2 });
      physicsOf(R.ranch.g)?.world.explode({ x: m.x, y: m.y + 0.5, z: m.z }, 3, 4);
      sfx('thunk-metal', 0.9, R.vol(c)); sfx('crack', 0.7, R.vol(c));
      const bill = Object.entries(m.def.cost ?? {}).filter(([, n]) => (n as number) > 0).slice(0, 3).map(([id, n]) => `${n} ${(ITEMS[id as ItemId]?.name ?? id).toLowerCase()}`).join(', ');
      R.ranch.f?.remove(m, true);
      try { floatText(R.ranch.g, m.x, m.y + 1.6, m.z, 'UNBOLTED', 'warn', { life: 3 }); } catch { /* no layer */ }
      toast(`<b>${run.rt.b.name}</b> unbolted the <b>${name}</b>: its parts dropped${bill ? ` (${bill} back in the stores)` : ''}. Place it again.`, 'warn', 5200);
      R.ranch.note(`${run.rt.b.name} unbolted the ${name}`);
      R.ranch.emit('beast-wrecked', { id: run.rt.b.id, kind: m.kind }); R.tally(run, 'machine unbolted');
      run.phase = 'storm'; run.at = 0;
    },
    end(R, run) { const m = R.building(run.at); if (m) m.work = 0; },
  },
  // ---------------------------------------------------------------------------------------------- LONGSTRIDE
  stampede: {
    label: 'STAMPEDE',
    start(R, run) {
      const c = run.rt.c!;
      R.speed(c, 1.7);
      R.ranch.pop(c, 'STAMPEDE: DROPS ITS LOAD', 'warn'); creatureCall(c, R.vol(c)); R.ranch.emote(c, 3, 6);
      R.ab(c, 'quake_drum', null);
      run.abT = 9; run.phase = 'run';
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      R.speed(c, 1.7); R.red(c);
      run.fxT -= dt; run.abT -= dt;
      // the next leg: a crate it has not hit yet within 30 m, else a bolt across the yard
      const crate = R.crate(run.at);
      if (!crate || run.phase === 'run') {
        if (run.fxT <= 0 || c.mind !== 'order') {
          run.fxT = rnd(2.5, 4);
          const next = R.crateNear(c, 30, run.hit);
          if (next && Math.random() < 0.75) { run.at = next.id; run.phase = 'crate'; }
          else { const a = Math.random() * Math.PI * 2, d = rnd(9, 16); R.ranch.run(c, c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, 1); }
        }
      }
      if (run.phase === 'crate') {
        const k = R.crate(run.at);
        if (!k) run.phase = 'run';
        else if (R.arrive(run, c, k.x, k.z, 1.0 + c.radius * 0.5, dt)) { R.knockOver(run, k); run.hit.set(-k.id, R.ranch.now); run.phase = 'run'; run.fxT = 0; }
      }
      // dust under its feet, trampling what it runs through
      if (Math.random() < dt * 8) dust(R.host()!, c.x, c.z, c.radius * 0.6, 2);
      R.trample(run, 4, 5);
      if (run.abT <= 0) {
        run.abT = rnd(8, 11);
        const o = R.nearest(c, 7);
        if (o && Math.random() < 0.5) R.ab(c, 'quill_volley', o); else R.ab(c, 'quake_drum', null);
      }
    },
    end(R, run) { if (run.rt.c) R.speed(run.rt.c, 0); },
  },
  // ---------------------------------------------------------------------------------------------- BURROWSNOUT
  undermine: {
    label: 'UNDERMINES',
    start(R, run) {
      const c = run.rt.c!, w = R.wallNear(run);
      run.at = w ? w.seg : -1; if (w) run.room = w.room.id;
      run.phase = w ? 'walk' : 'storm';
      R.ranch.pop(c, 'DIGS UNDER THE WALL', 'warn'); creatureCall(c, R.vol(c)); R.ranch.emote(c, 7, 5);
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      R.red(c);
      const room = R.roomFor(run), s = room && run.at >= 0 ? room.shell.plan.segs[run.at] : null;
      if (run.phase === 'storm' || !room || !s) { generic('UNDERMINES').tick(R, run, dt); return; }
      // the inside foot of the wall metre (it digs out under it)
      const px = s.mx - s.nx * (c.radius + 0.35), pz = s.mz - s.nz * (c.radius + 0.35);
      if (run.phase === 'walk') { if (R.arrive(run, c, px, pz, 0.4, dt)) { run.phase = 'dig'; run.work = 0; } return; }
      if (run.phase === 'done') { R.snout(c, 0); generic('UNDERMINES').tick(R, run, dt); return; }
      R.ranch.face(c, s.mx + s.nx, s.mz + s.nz); c.mind = 'idle'; c.order = null;
      R.snout(c, 1);
      run.work += dt; run.fxT -= dt;
      if (run.fxT <= 0) {
        run.fxT = 0.35;
        c.atkAnim = run.work % 1.4 < 0.4 ? 0 : c.atkAnim;
        const hx = c.x + Math.sin(c.yaw) * c.radius, hz = c.z + Math.cos(c.yaw) * c.radius, y = R.ranch.g.world.surfaceY(hx, hz);
        R.chips('dirt', hx, y + 0.1, hz, 5, -Math.sin(c.yaw), -Math.cos(c.yaw), 3);
        kickDust(R.ranch.g, hx, y + 0.08, hz, 4, { rx: 0.2, speed: 1, up: 0.7, size: 2.8, life: 0.8 });
        if (Math.random() < 0.5) sfx('thunk', 1.3, R.vol(c) * 0.6);
        // the spoil heap grows behind it
        const gx = c.x - Math.sin(c.yaw) * c.radius * 1.4, gz = c.z - Math.cos(c.yaw) * c.radius * 1.4;
        if (Math.random() < 0.3) R.gore()?.splat(gx + rnd(-0.3, 0.3), gz + rnd(-0.3, 0.3), rnd(0.5, 0.9), 0x5a4228, { cell: 2, rot: Math.random() * 6, life: 600 });
      }
      if (run.work < 9) return;
      // under the footing: the metre loses 40% of its hit points (it sags; a blow or two more takes it down)
      const hp = SHELL_MATS[room.mat]?.hpPerM ?? 60, P = physicsOf(R.ranch.g);
      const broke = P ? P.shells.damage(room, run.at, hp * 0.4, { x: c.x, y: c.y, z: c.z }) : false;
      R.chips('dirt', s.mx, room.y + 0.3, s.mz, 22, s.nx, s.nz, 4);
      dust(R.host()!, s.mx, s.mz, 1.4, 30);
      sfx('crack', 0.8, R.vol(c)); sfx('tree-creak', 1.3, R.vol(c) * 0.6);
      try { floatText(R.ranch.g, s.mx, room.y + 2.4, s.mz, broke ? 'WALL DOWN' : 'WALL -40% HP', 'warn', { life: 3 }); } catch { /* none */ }
      toast(`<b>${run.rt.b.name}</b> dug under the <b>${room.label()}</b>'s wall: that metre lost 40% of its strength.`, 'warn', 4800);
      R.ranch.emit('beast-undermined', { id: run.rt.b.id, room: room.id, seg: run.at }); R.tally(run, 'wall undermined');
      run.phase = 'done'; R.snout(c, 0);
    },
    end(R, run) { if (run.rt.c) R.snout(run.rt.c, 0); },
  },
  // ---------------------------------------------------------------------------------------------- PUFFRAM
  squeal: {
    label: 'PANIC SQUEAL',
    start(R, run) {
      const c = run.rt.c!;
      R.ranch.pop(c, 'PANIC SQUEAL', 'warn'); R.ranch.emote(c, 3, 6);
      R.speed(c, 1.3);
      run.fxT = 0.2; run.at = run.dur * 0.55;
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      const f = fxOf(c);
      // puffed up: its fleece stands out (the display morph), swelling with each squeal; shorn after the burst
      const swell = run.done ? 0 : Math.min(1, run.t / 6) * (0.75 + 0.25 * Math.sin(run.t * 9));
      if (f.flare) f.flare.value = swell;
      c.shrink = run.done ? 0.94 + Math.min(0.06, (run.t - run.at) * 0.004) : 1 + swell * 0.12;
      run.fxT -= dt; run.hitT -= dt;
      // a panicked zigzag round where it is
      if (run.hitT <= 0) { run.hitT = rnd(1.2, 2.2); const a = Math.random() * Math.PI * 2, d = rnd(2.5, 5); const [hx, hz] = R.spot(run); R.ranch.run(c, (hx + c.x) / 2 + Math.cos(a) * d, (hz + c.z) / 2 + Math.sin(a) * d, 0.6); }
      if (run.fxT <= 0) {
        run.fxT = 3.4;
        // the squeal: its recorded call pitched up, a ring of sound, every beast within 15 m loses 15 mood once
        creatureCall(c, R.vol(c)); sfx('call-woolpuff', 1.35, R.vol(c));
        const h = socketPos(c, 'mouth', new THREE.Vector3());
        ring(R.host()!, c.x, R.ranch.g.world.surfaceY(c.x, c.z), c.z, 7, 0xfff0d0, 48, true, 2.2);
        R.ranch.g.fx.burst(h.x, h.y, h.z, 6, 0xfff4e0, { glow: true, speed: 1.2, up: 0.6, size: 1.8, life: 0.4, grav: 0 });
        for (const q of R.ranch.rt.values()) {
          if (q === run.rt || !q.c || q.c.dead || q.b.dead || q.act === 'gone' || run.hit.has(q.b.id)) continue;
          if (Math.hypot(q.c.x - c.x, q.c.z - c.z) > 15) continue;
          run.hit.set(q.b.id, R.ranch.now);
          q.b.stress.v = Math.min(100, q.b.stress.v + 15);
          R.ranch.pop(q.c, '-15 MOOD', 'warn'); R.ranch.emote(q.c, 3, 3); R.tally(run, 'beasts -15 mood');
        }
      }
      // the height of it: the fleece bursts off (it drops its tail as it bolts)
      if (!run.done && run.t >= run.at) { run.done = true; R.fleeceBurst(run); }
    },
    end(R, run) { const c = run.rt.c; if (c) { c.shrink = 1; const f = fxOf(c); if (f.flare) f.flare.value = 0; R.speed(c, 0); } },
  },
  // ---------------------------------------------------------------------------------------------- LOOMBACK
  web: {
    label: 'WEBS THE DOOR',
    start(R, run) {
      const c = run.rt.c!, d = R.doorOf(run);
      run.at = d ? d.seg : -1; if (d) run.room = d.room.id;
      run.phase = d ? 'walk' : 'storm';
      R.ranch.pop(c, 'WEBS THE DOOR SHUT', 'warn'); creatureCall(c, R.vol(c)); R.ranch.emote(c, 7, 5);
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      R.red(c);
      const room = R.roomFor(run), s = room && run.at >= 0 ? room.shell.plan.segs[run.at] : null;
      if (run.phase === 'storm' || run.phase === 'done' || !room || !s) { generic('WEBS THE DOOR').tick(R, run, dt); return; }
      // it backs up to the door from inside, spinnerets to the opening
      const px = s.mx - s.nx * (c.radius + 0.6), pz = s.mz - s.nz * (c.radius + 0.6);
      if (run.phase === 'walk') { if (R.arrive(run, c, px, pz, 0.4, dt)) { run.phase = 'spin'; run.work = 0; } return; }
      R.ranch.face(c, s.mx - s.nx * 4, s.mz - s.nz * 4); c.mind = 'idle'; c.order = null;
      run.work += dt; run.fxT -= dt;
      const k = Math.min(1, run.work / 8);
      R.webAt(room, run.at, k);
      if (run.fxT <= 0) {
        run.fxT = 0.12;
        const from = socketPos(c, 'tail', new THREE.Vector3());
        const along = new THREE.Vector3(s.dx, 0, s.dz), u = rnd(-0.45, 0.45), y = room.y + rnd(0.1, 2.0);
        const to = new THREE.Vector3(s.mx + along.x * u, y, s.mz + along.z * u);
        const n = 10;
        for (let i = 0; i <= n; i++) { const p = from.clone().lerp(to, i / n); p.y -= Math.sin((i / n) * Math.PI) * 0.15; R.ranch.g.fx.burst(p.x, p.y, p.z, 1, SILK, { glow: true, speed: 0.05, up: 0, size: 1.1, life: 0.5, grav: 0 }); }
        if (Math.random() < 0.25) sfx('ab-hiss', 1.8, R.vol(c) * 0.4);
      }
      if (run.work < 8) return;
      run.phase = 'done';
      R.webDone(room, run.at); R.tally(run, 'door webbed');
      toast(`<b>${run.rt.b.name}</b> webbed the <b>${room.label()}</b>'s door shut: the beasts inside cannot get out to work until the drone cuts it.`, 'warn', 5200);
    },
    end() { /* the web stays until the drone cuts it */ },
  },
  // ---------------------------------------------------------------------------------------------- TANKFROG
  burst: {
    label: 'BURSTS OUT',
    start(R, run) {
      const c = run.rt.c!, w = R.wallNear(run);
      run.at = w ? w.seg : -1; if (w) run.room = w.room.id;
      run.phase = w ? 'walk' : 'wander';
      R.ranch.pop(c, 'BURSTS THE PEN WALL', 'warn'); creatureCall(c, R.vol(c)); R.ranch.emote(c, 7, 5);
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      R.red(c);
      const room = R.roomFor(run), s = room && run.at >= 0 ? room.shell.plan.segs[run.at] : null;
      run.abT -= dt;
      if (run.phase === 'walk' || run.phase === 'ram') {
        if (!room || !s) { run.phase = 'wander'; return; }
        const px = s.mx - s.nx * (c.radius + 0.9), pz = s.mz - s.nz * (c.radius + 0.9);
        if (run.phase === 'walk') { if (R.arrive(run, c, px, pz, 0.4, dt)) { run.phase = 'ram'; run.work = 0; run.hitT = 0.4; } return; }
        // a ram: back off, then throw its weight at the wall
        R.ranch.face(c, s.mx + s.nx, s.mz + s.nz); c.order = null; c.mind = 'idle';
        run.hitT -= dt; run.work += dt;
        if (run.hitT <= 0) {
          run.hitT = 1.3;
          c.atkAnim = 0;
          c.vx += s.nx * 5; c.vz += s.nz * 5;
          sfx('thunk', 0.8, R.vol(c)); sfx('hit', c.size, R.vol(c) * 0.7);
          const hp = room ? SHELL_MATS[room.mat]?.hpPerM ?? 60 : 60, P = physicsOf(R.ranch.g);
          const broke = P ? P.shells.damage(room, run.at, hp * 0.36, { x: c.x - s.nx, y: c.y + 0.6, z: c.z - s.nz }) : run.work > 4;
          kickDust(R.ranch.g, s.mx, room.y + 0.1, s.mz, 8, { rx: 0.5, speed: 1.4, up: 0.8, size: 3, life: 0.8 });
          if (broke || run.work > 7 || !room.shell.plan.segs[run.at] || room.shell.broken.has(run.at)) {
            if (!broke && P && !room.shell.broken.has(run.at)) P.shells.breakSeg(room, run.at, { x: c.x, y: c.y + 0.6, z: c.z });
            toast(`<b>${run.rt.b.name}</b> burst a wall of the <b>${room.label()}</b> and wanders out.`, 'warn', 4600);
            R.ranch.emit('beast-burst', { id: run.rt.b.id, room: room.id, seg: run.at }); R.tally(run, 'wall burst');
            run.phase = 'wander'; run.fxT = 0;
            R.ranch.run(c, s.mx + s.nx * 6, s.mz + s.nz * 6, 1);
          }
        }
        return;
      }
      // out: wandering wide of the pen, sicking oil at what comes near
      run.fxT -= dt;
      if (run.fxT <= 0 || (c.mind !== 'order' && c.mind !== 'wander')) {
        run.fxT = rnd(4, 7);
        const b = room ? boundsOf(room.outline) : { cx: c.x, cz: c.z }, a = Math.random() * Math.PI * 2, d = rnd(10, 20);
        R.ranch.walk(c, b.cx + Math.cos(a) * d, b.cz + Math.sin(a) * d, 1);
      }
      if (run.abT <= 0) { run.abT = 2; const o = R.nearest(c, 3.5); if (o && R.ab(c, 'stomach_oil', o)) run.abT = 12; }
    },
    end() { /* it walks home (the ranch's own behaviour) */ },
  },
  // ---------------------------------------------------------------------------------------------- GRAVELMAW
  eatCrates: {
    label: 'EATS THE CRATES',
    start(R, run) {
      const c = run.rt.c!;
      const k = R.plateCrate(c, 40);
      run.at = k?.id ?? 0; run.phase = k ? 'walk' : 'storm';
      R.ranch.pop(c, 'EATS THE CRATES', 'warn'); creatureCall(c, R.vol(c)); R.ranch.emote(c, 5, 5);
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      R.red(c);
      run.abT -= dt;
      // anything that comes close gets blood squirted from its eyes
      if (run.abT <= 0) { run.abT = 1.5; const o = R.nearest(c, 3); if (o && R.ab(c, 'blood_squirt', o)) run.abT = 12; }
      // pellets due out (eaten plates, a few seconds through the gizzard)
      if (run.work > 0 && run.t >= run.hitT) {
        const n = Math.round(run.work); run.work = 0;
        const out = itemOr('iron_pellet'), f = R.ranch.f;
        const got = f && ITEMS[out as ItemId] ? f.add(out as ItemId, n, c.x, c.z) : 0;
        const bx = c.x - Math.sin(c.yaw) * c.radius, bz = c.z - Math.cos(c.yaw) * c.radius;
        kickDust(R.ranch.g, bx, c.y + 0.05, bz, 6, { rx: 0.3, speed: 0.8, up: 0.35, size: 2.6, life: 0.8 });
        sfx('squelch', 1.3, R.vol(c) * 0.6);
        if (got > 0) R.ranch.pop(c, `+${got} IRON PELLETS`, 'info');
      }
      const k = R.crateById(run.at);
      if (run.phase === 'storm' || !k) {
        if (run.phase !== 'storm') { const nx = R.plateCrate(c, 40); if (nx) { run.at = nx.id; run.phase = 'walk'; return; } run.phase = 'storm'; }
        generic('EATS THE CRATES').tick(R, run, dt); return;
      }
      const b = k.b as unknown as { x: number; z: number; y?: number };
      if (run.phase === 'walk') { if (R.arrive(run, c, b.x, b.z, 0.6 + c.radius * 0.4, dt)) { run.phase = 'eat'; run.fxT = 0.5; run.walkT = 0; } return; }
      R.ranch.face(c, b.x, b.z); c.mind = 'idle'; c.order = null;
      run.fxT -= dt;
      if (run.fxT > 0) return;
      run.fxT = 2.5;
      const plate = R.plateIn(k);
      if (!plate) { run.at = 0; return; }
      const S = R.storage(); if (!S) return;
      const ate = S.remove(k, plate, 2);
      c.atkAnim = 0;
      sfx('crack', 1.4, R.vol(c)); sfx('clank', 1.2, R.vol(c) * 0.7);
      const y = (b.y ?? R.ranch.g.world.surfaceY(b.x, b.z)) + 0.7;
      R.chips('metal', b.x, y, b.z, 6, c.x - b.x, c.z - b.z, 2.5);
      try { floatText(R.ranch.g, b.x, y + 0.5, b.z, `-${ate} ${(ITEMS[plate]?.name ?? plate).toUpperCase()}`, 'warn', { life: 2 }); } catch { /* none */ }
      run.work += ate; run.hitT = run.t + 4; R.tally(run, 'plates eaten', ate);
    },
    end(R, run) {
      // what is still in the gizzard comes out
      const c = run.rt.c, f = R.ranch.f, out = itemOr('iron_pellet');
      if (c && f && run.work > 0 && ITEMS[out as ItemId]) f.add(out as ItemId, Math.round(run.work), c.x, c.z);
    },
  },
  // ---------------------------------------------------------------------------------------------- BULWARK
  berserk: {
    label: 'BERSERK',
    start(R, run) {
      const c = run.rt.c!;
      run.target = R.victim(run);
      vignette(true);
      sfx('spawn-alarm', 1, 0.9); sfx('roar', c.size, R.vol(c)); creatureCall(c, R.vol(c));
      R.ranch.pop(c, 'BERSERK', 'warn'); R.ranch.emote(c, 7, 8);
      R.ranch.g.fx.burst(c.x, c.y + c.size, c.z, 16, 0xff3020, { glow: true, speed: 2, up: 1.6, size: 2.4, life: 0.7 });
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      const g = R.ranch.g;
      R.red(c, true); R.speed(c, 1.25);
      const f = fxOf(c); if (f.flare) f.flare.value = 1;
      run.hitT -= dt;
      let tx: number, tz: number, reach: number, vict: Creature | null = null;
      if (run.target > 0) {
        vict = g.world.get(run.target) ?? null;
        if (!vict || vict.dead) { run.target = R.victim(run); return; }
        tx = vict.x; tz = vict.z; reach = c.radius + vict.radius + 0.5;
      } else { const pod = g.colony?.pod; if (!pod) return; tx = pod.x; tz = pod.z; reach = c.radius + 2.6; }
      const d = Math.hypot(c.x - tx, c.z - tz);
      if (d > reach) { R.ranch.run(c, tx, tz, reach * 0.8); if (Math.random() < dt * 6) dust(R.host()!, c.x, c.z, c.radius * 0.5, 2); return; }
      R.ranch.face(c, tx, tz); c.mind = 'idle'; c.order = null;
      if (run.hitT > 0) return;
      run.hitT = 1.3;
      c.atkAnim = 0;
      if (vict) R.blow(run, vict, 8, { knock: 7, up: 2.6 });
      else {
        // the pod: horns on the hull, sparks, a dent in the plating
        const hx = (c.x + tx) / 2, hz = (c.z + tz) / 2, pod = g.colony?.pod as unknown as { hp?: number; maxHp?: number } | undefined;
        g.fx.spray(hx, c.y + c.size * 0.4, hz, c.x - tx, 0.5, c.z - tz, 14, 0xffc860, { glow: true, speed: 4, size: 1.6, life: 0.45, grav: 9, cone: 0.8 });
        R.chips('metal', hx, c.y + c.size * 0.4, hz, 6, c.x - tx, c.z - tz, 3);
        sfx('clank', 0.8, R.vol(c)); sfx('crack', 1, R.vol(c) * 0.7);
        if (pod && typeof pod.hp === 'number') pod.hp = Math.max(1, pod.hp - 6);
        c.vx -= (tx - c.x) / (d || 1) * 3; c.vz -= (tz - c.z) / (d || 1) * 3;
      }
    },
    end(R, run) { vignette(false); const c = run.rt.c; if (c) { R.speed(c, 0); const f = fxOf(c); if (f.flare) f.flare.value = 0; } },
  },
  // ---------------------------------------------------------------------------------------------- SNAPJACK
  hunt: {
    label: 'HUNTS THE HERD',
    start(R, run) {
      const c = run.rt.c!;
      run.target = R.grazer(run); run.phase = 'stalk';
      R.ranch.pop(c, 'HUNTS THE HERD', 'warn'); R.ranch.emote(c, 7, 6);
      vignette(true);
      run.abT = 3;
    },
    tick(R, run, dt) {
      const c = run.rt.c; if (!c) return;
      const g = R.ranch.g;
      R.red(c, true);
      let v = run.target > 0 ? g.world.get(run.target) ?? null : null;
      if (!v || v.dead) { run.target = R.grazer(run); v = run.target > 0 ? g.world.get(run.target) ?? null : null; run.phase = 'stalk'; if (!v) { generic('HUNTS THE HERD').tick(R, run, dt); return; } }
      const d = Math.hypot(v.x - c.x, v.z - c.z), reach = c.radius + v.radius + 0.4;
      run.hitT -= dt; run.abT -= dt;
      if (run.phase === 'stalk') {
        // crouched, slow, straight at it (the stalker's carriage); close enough, or seen: the rush
        c.order = null; c.target = v.id; c.mind = 'stalk';
        if (d < 5 || run.t > run.dur * 0.3) { run.phase = 'rush'; creatureCall(c, R.vol(c)); sfx('roar', c.size * 0.8, R.vol(c) * 0.8); }
        return;
      }
      // the rush: it runs the grazer down, bites, throws it; the grazer bolts
      c.target = 0;
      R.speed(c, 1.35);
      if (d > reach) { R.ranch.run(c, v.x, v.z, reach * 0.7); return; }
      R.ranch.face(c, v.x, v.z); c.mind = 'idle'; c.order = null;
      if (run.abT <= 0 && R.ab(c, 'sonic_snap', v)) { run.abT = 9; run.hitT = 0.8; return; }
      if (run.hitT > 0) return;
      run.hitT = 1.1;
      c.atkAnim = 0;
      R.blow(run, v, 7, { knock: 5, up: 2, bite: true });
      if (!v.dead && !v.order) { v.mind = 'flee'; v.fleeT = 3; v.target = c.id; v.scareX = c.x; v.scareZ = c.z; }
    },
    end(R, run) { vignette(false); const c = run.rt.c; if (c) { R.speed(c, 0); if (c.mind === 'stalk') { c.mind = 'idle'; c.target = 0; } } },
  },
};
const defOf = (k: RogueKind | 'generic'): RogueDef => (k === 'generic' ? generic('ROGUE') : DEF[k] ?? generic('ROGUE'));
/** the episode's name on the card ("STAMPEDE") */
export const rogueLabel = (k: RogueKind | 'generic') => defOf(k).label;

export class RogueRuns {
  readonly runs = new Map<number, RogueRun>();
  readonly fouls = new Map<number, Foul>();
  readonly webs = new Map<number, Web>();
  private webDraft = new Map<number, Web>();
  constructor(readonly ranch: Ranch) {}
  /** the kind a beast's episode takes: its job's (no job: a generic rampage round its pen) */
  kindOf(rt: Rt): RogueKind | 'generic' { const j = rt.b.jobs[0]; return j ? JOB[j].rogue.kind : 'generic'; }
  start(rt: Rt, dur: number) {
    const c = rt.c; if (!c) return;
    const kind = this.kindOf(rt), room = this.ranch.roomOf(rt) ?? this.ranch.roomAt(c.x, c.z);
    const run: RogueRun = { rt, kind, t: 0, dur, room: room?.id ?? null, target: 0, hitT: 0.6, fxT: 0, phase: '', at: 0, work: 0, done: false, abT: 0, hit: new Map(), acts: {} };
    this.runs.set(rt.b.id, run);
    this.ranch.setAct(rt, 'rogue');
    rt.op = null; rt.sampler = null;
    this.defFor(run).start(this, run);
    const j = rt.b.jobs[0];
    this.ranch.note(`${rt.b.name} went rogue (${this.defFor(run).label.toLowerCase()})`);
    this.ranch.emit('beast-rogue', { id: rt.b.id, kind: kind, dur, text: j ? JOB[j].rogue.text : 'storms round its pen', label: this.defFor(run).label });
    // the card says it (ui/lab7/rogueCard.ts); without a card layer the toast does
    if (!this.cards) toast(`<b>${rt.b.name}</b> goes rogue: ${j ? JOB[j].rogue.text : 'it storms round its pen'} (${Math.round(dur)} s)`, 'warn', 5000);
  }
  /** a rogue card layer is up (it shows the episodes instead of the toast) */
  cards = false;
  private defFor(run: RogueRun) { return defOf(run.kind); }
  end(rt: Rt) {
    const run = this.runs.get(rt.b.id); if (!run) return;
    this.runs.delete(rt.b.id);
    this.defFor(run).end(this, run);
    this.ranch.setAct(rt, 'idle');
    if (rt.c) { rt.c.order = null; rt.c.mind = 'idle'; rt.c.shrink = 1; this.ranch.pop(rt.c, 'SPENT', 'info'); this.ranch.emote(rt.c, 6, 4); }
    this.ranch.note(`${rt.b.name} is spent`);
    this.ranch.emit('beast-rogue-end', { id: rt.b.id, kind: run.kind, stress: rt.b.stress.v, immune: rt.b.stress.immuneUntil - this.ranch.now, acts: run.acts, t: run.t });
  }
  update(dt: number) {
    for (const run of [...this.runs.values()]) {
      run.t += dt;
      if (run.rt.b.dead || !run.rt.c || run.rt.c.dead) { this.runs.delete(run.rt.b.id); this.defFor(run).end(this, run); continue; }
      try { this.defFor(run).tick(this, run, dt); } catch (e) { console.error('rogue', run.kind, e); }
    }
    if (![...this.runs.values()].some((r) => r.kind === 'berserk' || r.kind === 'hunt')) vignette(false);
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
        this.ranch.g.fx.dust(x, y + 0.2, z, 2, STINK, { rx: 0.2, speed: 0.25, up: 0.7, size: 3.4, life: 1.8, grav: -0.5, alpha: 0.5 });
      }
      if (f.noteT <= 0) {
        f.noteT = 3;
        for (const m of this.machinesIn(r)) try { floatText(this.ranch.g, m.x, m.y + m.def.h + 0.6, m.z, '-50% FOULED', 'warn', { life: 2.6 }); } catch { /* none */ }
      }
    }
    // a webbed door's silk sways
    for (const w of this.webs.values()) w.mesh.rotation.z = Math.sin(this.ranch.now * 1.3 + w.seg) * 0.01;
  }
  // ------------------------------------------------------------------ helpers the kinds use
  host() { return faunaOf(this.ranch.g)?.host ?? null; }
  gore() { return this.host()?.gore() ?? null; }
  storage() { return (this.ranch.g as unknown as { storage?: import('../inv/storage').Storage }).storage ?? null; }
  /** how loud a sound at the beast is where the camera looks */
  vol(c: Creature) { try { return this.ranch.g.audible(c.x, c.z); } catch { return 0.6; } }
  /** fire a weird ability now (free: the episode's own moment), at a creature or straight ahead */
  ab(c: Creature, id: string, target: Creature | null): boolean {
    const A = faunaOf(this.ranch.g)?.abilities; if (!A) return false;
    let ok = false;
    try { ok = A.use(c, id, target, { free: true, trigger: 'manual' }); } catch (e) { console.error('rogue ability', id, e); return false; }
    const run = ok ? this.runs.get(this.ranch.of(c)?.b.id ?? -1) : null; if (run) this.tally(run, id);
    return ok;
  }
  /** walking to its work: there, or near enough after 10 s (a bed or a machine in the way), or 20 s gone (the
   *  seconds on run.walkT) */
  arrive(run: RogueRun, c: Creature, x: number, z: number, tol: number, dt: number): boolean {
    run.walkT = (run.walkT ?? 0) + dt;
    const ok = this.ranch.run(c, x, z, tol) || (run.walkT > 10 && Math.hypot(c.x - x, c.z - z) < tol + 3) || run.walkT > 20;
    if (ok) run.walkT = 0;
    return ok;
  }
  /** count what a run did */
  tally(run: RogueRun, k: string, n = 1) { run.acts[k] = (run.acts[k] ?? 0) + n; }
  /** the rogue's red pulse on its body (a frenzied hunter's); `hard`: the berserker's */
  red(c: Creature, hard = false) {
    const t = this.ranch.now * (hard ? 7 : 5) + c.id;
    c.fx.flashCol.value.setHex(0xb0382a);
    c.fx.flash.value = Math.max(c.fx.flash.value, (hard ? 0.22 : 0.14) + (hard ? 0.18 : 0.12) * Math.max(0, Math.sin(t)));
  }
  /** its pace (game/world.ts moveMul reads __speedMul; 0 clears it) */
  speed(c: Creature, k: number) { (c as unknown as { __speedMul?: number }).__speedMul = k > 0 ? k : undefined; }
  /** snout to the ground (the animator's probe hook, where it has one) */
  snout(c: Creature, k: number) { const an = c.anim as unknown as { probe?: (k: number) => void }; if (typeof an.probe === 'function') an.probe(k); }
  /** debris chips (the physics pool) flying from a point, along (dx, dz) */
  chips(kind: 'metal' | 'dirt' | 'wood' | 'stone', x: number, y: number, z: number, n: number, dx = 0, dz = 0, speed = 3) {
    const P = physicsOf(this.ranch.g); if (!P) { this.ranch.g.fx.burst(x, y, z, n, kind === 'metal' ? 0x8a8a90 : 0x6a5236, { speed, up: 1.6, size: 2, life: 0.7, grav: 9 }); return; }
    const l = Math.hypot(dx, dz) || 1;
    try { P.chips.spray(kind, { x, y, z }, n, { dir: { x: dx / l * (dx || dz ? 1 : 0), y: 1, z: dz / l * (dx || dz ? 1 : 0) }, speed, spread: 0.8, up: 1.5 }); } catch { /* pool */ }
  }
  /** a stamp of dust (the generic rampage) */
  kick(c: Creature) { const H = this.host(); if (H) dust(H, c.x, c.z, c.radius * 0.6, 6); }
  /** the nearest other creature within r (a ranch beast or a wild one) */
  nearest(c: Creature, r: number): Creature | null {
    let best: Creature | null = null, bd = r;
    this.ranch.g.world.near(c.x, c.z, r, (o) => { if (o === c || o.dead) return; const d = Math.hypot(o.x - c.x, o.z - c.z) - o.radius; if (d < bd) { bd = d; best = o; } });
    return best;
  }
  /** a physical blow from the rogue on a creature: damage (the beast's own health too), the wound, a knock-back and a
   *  stagger, the hit sound; a bite bleeds */
  blow(run: RogueRun, v: Creature, dmg: number, o: { knock: number; up: number; bite?: boolean }) {
    const c = run.rt.c!, g = this.ranch.g, dx = v.x - c.x, dz = v.z - c.z, d = Math.hypot(dx, dz) || 1;
    const dir = new THREE.Vector3(dx / d, 0.25, dz / d);
    this.tally(run, o.bite ? 'bites' : 'blows');
    const vr = this.ranch.of(v);
    g.world.damage(v, dmg * 0.8, null);
    if (vr) {
      for (const e of hurtBeast(vr.b, dmg, 'fight', this.ranch.now)) if (e.k === 'died') this.ranch.died(vr);
      vr.b.stress.v = Math.min(100, vr.b.stress.v + 6);
      this.ranch.pop(v, `-${dmg}`, 'warn');
    }
    v.fx.flash.value = 1; v.fx.flashCol.value.setRGB(1, 0.3, 0.25);
    this.gore()?.hit(v, dir, dmg, { blunt: !o.bite });
    // the push: the physics team's creature impulse when it is in, else the fauna runtime's shove (throws small bodies)
    const m = Math.max(1, v.mass), push = { x: dir.x * o.knock * m * 0.6, y: o.up * m * 0.3, z: dir.z * o.knock * m * 0.6 };
    const at = { x: v.x - dir.x * v.radius, y: v.y + v.size * 0.4, z: v.z - dir.z * v.radius };
    if (!(BEAST_HIT.impulse && BEAST_HIT.impulse(v, push, at))) faunaOf(g)?.abilities.knock(v, dir.x, dir.z, o.knock);
    v.stunT = Math.max(v.stunT, 0.5);
    const hx = (c.x + v.x) / 2, hz = (c.z + v.z) / 2, hy = v.y + v.size * 0.4;
    if (o.bite) g.fx.burst(hx, hy, hz, 12, 0xa82a2a, { speed: 2, up: 1.2, size: 2.4, life: 0.6, grav: 6 });
    kickDust(g, v.x, v.y + 0.05, v.z, o.bite ? 5 : 8, { rx: v.size * 0.3, speed: 1.3, up: 0.4, size: 2.4 + v.size * 0.5, life: 0.8 });
    sfx('hit', Math.max(0.5, c.size), this.vol(c)); sfx('thunk', 0.9, this.vol(c) * 0.6);
    this.host()?.shake?.(0.02, 0.15);
    if (v.hp <= 0 && !v.dead) g.world.kill(v, c);
  }
  /** the stampede tramples what it runs through (each creature once in 1.5 s) */
  trample(run: RogueRun, dmg: number, knock: number) {
    const c = run.rt.c!; if (Math.hypot(c.vx, c.vz) < 1.5) return;
    this.ranch.g.world.near(c.x, c.z, c.radius + 1.6, (o) => {
      if (o === c || o.dead || Math.hypot(o.x - c.x, o.z - c.z) > c.radius + o.radius + 0.3) return;
      if (this.ranch.now - (run.hit.get(o.id) ?? -9) < 1.5) return;
      run.hit.set(o.id, this.ranch.now);
      this.blow(run, o, dmg, { knock, up: 2.2 });
    });
  }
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
  /** the hunter's prey: the nearest penned grazer (a fodder eater with a home), else any grazer within 40 m */
  grazer(run: RogueRun): number {
    const c = run.rt.c!; let best = 1e9, id = 0;
    for (const q of this.ranch.rt.values()) {
      if (q === run.rt || !q.c || q.c.dead || q.b.dead || q.act === 'gone' || body(q.b).diet !== 'fodder') continue;
      const d = Math.hypot(q.c.x - c.x, q.c.z - c.z) - (q.home !== null ? 30 : 0);
      if (d < best && d < 40) { best = d; id = q.c.id; }
    }
    return id;
  }
  building(id: number): FBuilding | null { const f = this.ranch.f; if (!f || !id) return null; const b = f.buildings.find((q) => q.id === id); return b && !b.dead ? b : null; }
  /** the machine a Wrecker goes for: one in its room, else the nearest within r */
  machineNear(run: RogueRun, r: number): FBuilding | null {
    const f = this.ranch.f, c = run.rt.c!; if (!f) return null;
    const home = this.roomFor(run);
    let best: FBuilding | null = null, bd = r;
    for (const b of f.buildings) {
      if (b.dead || !(b.def.station || b.def.extract)) continue;
      const d = Math.hypot(b.x - c.x, b.z - c.z) - (home?.contains(b.x, b.z) ? 100 : 0);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  machinesIn(r: Room): FBuilding[] { const f = this.ranch.f; return f ? f.buildings.filter((b) => !b.dead && (b.def.station || b.def.extract) && r.contains(b.x, b.z)) : []; }
  // ---- crates (game.storage containers)
  private crates() { const S = this.storage(); return S ? S.containers.filter((k) => k.b && !(k.b as { dead?: boolean }).dead) : []; }
  crateById(id: number) { return this.crates().find((k) => (k.b as { id: number }).id === id) ?? null; }
  /** a crate's building by id (the stampede's target) */
  crate(id: number): { id: number; x: number; z: number } | null { const k = this.crateById(id); return k ? (k.b as unknown as { id: number; x: number; z: number }) : null; }
  crateNear(c: Creature, r: number, hit: Map<number, number>): { id: number; x: number; z: number } | null {
    let best: { id: number; x: number; z: number } | null = null, bd = r;
    for (const k of this.crates()) { const b = k.b as unknown as { id: number; x: number; z: number }; if (hit.has(-b.id) || !k.contents().length) continue; const d = Math.hypot(b.x - c.x, b.z - c.z); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  /** a plate the crate holds (iron first) */
  plateIn(k: import('../inv/container').Container): ItemId | null {
    const all = k.contents().filter((e) => e.n > 0 && /plate/.test(e.item));
    return (all.find((e) => e.item === 'iron_plate') ?? all[0])?.item ?? null;
  }
  plateCrate(c: Creature, r: number) {
    let best: import('../inv/container').Container | null = null, bd = r;
    for (const k of this.crates()) { if (!this.plateIn(k)) continue; const b = k.b as unknown as { x: number; z: number }; const d = Math.hypot(b.x - c.x, b.z - c.z); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  /** the stampede hits a crate: it rocks, a third of its stacks spill into the pod's hold (the arms sort them back) */
  knockOver(run: RogueRun, b: { id: number; x: number; z: number }) {
    const S = this.storage(), k = this.crateById(b.id), c = run.rt.c!; if (!S || !k) return;
    let n = 0;
    for (const e of k.contents()) { const m = Math.ceil(e.n / 3); n += S.move(k, S.hold, e.item, m); }
    const y = this.ranch.g.world.surfaceY(b.x, b.z) + 0.5;
    this.chips('wood', b.x, y, b.z, 14, b.x - c.x, b.z - c.z, 4);
    this.chips('metal', b.x, y + 0.2, b.z, 8, b.x - c.x, b.z - c.z, 3);
    physicsOf(this.ranch.g)?.world.explode({ x: b.x, y, z: b.z }, 2.5, 3);
    sfx('thunk', 0.8, this.vol(c)); sfx('clank', 1, this.vol(c) * 0.8);
    try { floatText(this.ranch.g, b.x, y + 1.2, b.z, n ? `KNOCKED OVER: ${n} SPILLED` : 'KNOCKED OVER', 'warn', { life: 2.6 }); } catch { /* none */ }
    c.vx *= 0.4; c.vz *= 0.4; c.stunT = Math.max(c.stunT, 0.3);
    this.ranch.emit('beast-spilled', { id: run.rt.b.id, crate: b.id, n }); this.tally(run, 'crates knocked over');
  }
  // ---- walls and doors
  /** the standing plain wall metre of its room (or the room it stands in) nearest it */
  wallNear(run: RogueRun): { room: Room; seg: number } | null {
    const c = run.rt.c!, room = this.roomFor(run) ?? this.ranch.roomAt(c.x, c.z); if (!room) return null;
    const doors = new Set(room.openings.map((o) => o.seg));
    let best = -1, bd = 1e9;
    for (const s of room.shell.plan.segs) {
      if (doors.has(s.key) || room.shell.broken.has(s.i)) continue;
      const d = Math.hypot(s.mx - c.x, s.mz - c.z); if (d < bd) { bd = d; best = s.i; }
    }
    return best >= 0 ? { room, seg: best } : null;
  }
  /** its room's door metre */
  doorOf(run: RogueRun): { room: Room; seg: number } | null {
    const c = run.rt.c!, room = this.roomFor(run) ?? this.ranch.roomAt(c.x, c.z); if (!room) return null;
    const o = room.openings.find((q) => q.kind === 'door') ?? room.openings[0]; if (!o) return null;
    const s = room.shell.plan.segs.find((q) => q.key === o.seg);
    return s ? { room, seg: s.i } : null;
  }
  /** the silk across a door, k (0..1) of it spun: radials from the frame to a hub, then the spiral */
  webAt(r: Room, seg: number, k: number) {
    const s = r.shell.plan.segs[seg]; if (!s) return;
    let w = this.webDraft.get(r.id) ?? this.webs.get(r.id);
    if (!w) {
      const geo = new THREE.BufferGeometry();
      const mat = new THREE.LineBasicMaterial({ color: SILK, transparent: true, opacity: 0.9 });
      const mesh = new THREE.LineSegments(geo, mat); mesh.name = 'web'; mesh.renderOrder = 3;
      mesh.position.set(s.mx, r.y, s.mz); mesh.rotation.y = Math.atan2(s.dx, s.dz) - Math.PI / 2;
      this.ranch.g.world.scene.add(mesh);
      w = { room: r.id, seg, mesh, at: this.ranch.now };
      this.webDraft.set(r.id, w);
    }
    const W = 0.95, H = 2.05, hub = [0.04, 1.15], pts: number[] = [];
    const rad = 14, rings = 9;
    const frame = (a: number): [number, number] => { const dx = Math.cos(a), dy = Math.sin(a); const tx = dx ? (dx > 0 ? (W / 2 - hub[0]) / dx : (-W / 2 - hub[0]) / dx) : 1e9, ty = dy ? (dy > 0 ? (H - hub[1]) / dy : (0.02 - hub[1]) / dy) : 1e9; const t = Math.min(tx, ty); return [hub[0] + dx * t, hub[1] + dy * t]; };
    const nR = Math.round(rad * Math.min(1, k * 2.2));
    for (let i = 0; i < nR; i++) { const a = (i / rad) * Math.PI * 2 + 0.13, [x, y] = frame(a); pts.push(hub[0], hub[1], 0, x, y, 0); }
    const spiral = Math.max(0, k * 2.2 - 1) / 1.2;
    for (let j = 1; j <= Math.round(rings * Math.min(1, spiral)); j++) {
      const f = j / (rings + 1);
      for (let i = 0; i < rad; i++) {
        const a0 = (i / rad) * Math.PI * 2 + 0.13, a1 = ((i + 1) / rad) * Math.PI * 2 + 0.13, p0 = frame(a0), p1 = frame(a1);
        const sag = 0.03 * Math.sin(i * 1.7 + j);
        pts.push(hub[0] + (p0[0] - hub[0]) * f, hub[1] + (p0[1] - hub[1]) * f - sag, 0, hub[0] + (p1[0] - hub[0]) * f, hub[1] + (p1[1] - hub[1]) * f - sag, 0);
      }
    }
    w.mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    w.mesh.geometry.computeBoundingSphere();
  }
  webDone(r: Room, seg: number) {
    this.webAt(r, seg, 1);
    const w = this.webDraft.get(r.id); if (!w) return;
    this.webDraft.delete(r.id); this.webs.set(r.id, w);
    sfx('ab-hiss', 1.4, 0.5);
    this.ranch.emit('room-webbed', { room: r.id, seg });
    this.ranch.g.emit('beast-clean' as never, { room: r.id } as never);
  }
  /** a webbed room: its beasts inside cannot get out to work */
  isWebbed(roomId: number | null) { return roomId !== null && this.webs.has(roomId); }
  // ---- the Puffram's burst
  fleeceBurst(run: RogueRun) {
    const c = run.rt.c!, g = this.ranch.g, H = this.host();
    const at = new THREE.Vector3(c.x, c.y + c.size * 0.55, c.z);
    sfx('ab-burst', 1.2, this.vol(c)); sfx('ab-pop', 0.8, this.vol(c));
    g.fx.dust(at.x, at.y, at.z, 40, WOOL, { rx: c.size * 0.3, speed: 3.6, up: 1.8, size: 4.4, life: 1.8, grav: 0.6, alpha: 0.85 });
    kickDust(g, c.x, c.y + 0.05, c.z, 16, { rx: c.size * 0.45, speed: 2.4, up: 0.5, size: 3.4, life: 1.1 });
    if (H) { cloud(H, at.x, at.y - 0.2, at.z, 2.4, 40, WOOL, 0xe0d8c0); ring(H, c.x, g.world.surfaceY(c.x, c.z), c.z, 4, WOOL, 56, false, 3.4); }
    for (let i = 0; i < 10; i++) this.gore()?.splat(c.x + rnd(-2, 2), c.z + rnd(-2, 2), rnd(0.25, 0.6), 0xe8e2d2, { cell: 2 + (i % 4), rot: Math.random() * 6, life: 240 });
    physicsOf(g)?.world.explode({ x: at.x, y: at.y, z: at.z }, 3.5, 4);
    H?.shake?.(0.05, 0.3);
    // the blast knocks the nearest flat; the wool and glue sticks to them
    const A = faunaOf(g)?.abilities;
    g.world.near(c.x, c.z, 3.5, (o) => {
      if (o === c || o.dead) return;
      const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz) || 1;
      A?.knock(o, dx / d, dz / d, 5 * (1 - d / 4.5));
      A?.apply(o, 'glued', 4, c);
    });
    // the fleece is gone (it grows again from nothing); it drops its tail as it bolts
    run.rt.prod = 0; run.rt.shear = null;
    this.ranch.pop(c, 'ITS FLEECE BURSTS', 'warn');
    this.ab(c, 'tail_drop', this.nearest(c, 8));
    this.ranch.emit('beast-fleece-burst', { id: run.rt.b.id }); this.tally(run, 'fleece burst');
  }
  /** the factory's speed multiplier for a machine (0.5 in a fouled room) */
  slow(b: FBuilding): number {
    if (!this.fouls.size) return 1;
    for (const f of this.fouls.values()) { const r = this.roomById(f.room); if (r && r.contains(b.x, b.z)) return 0.5; }
    return 1;
  }
  /** fouled or webbed: the drone has work there (robot/lead.ts 'clean') */
  isFouled(roomId: number) { return this.fouls.has(roomId) || this.webs.has(roomId); }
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
  /** the drone has cleaned the room (robot/lead.ts): the dung, or the web across its door */
  unfoul(roomId: number) {
    const f = this.fouls.get(roomId), w = this.webs.get(roomId);
    if (w) {
      w.mesh.parent?.remove(w.mesh); w.mesh.geometry.dispose(); (w.mesh.material as THREE.Material).dispose();
      this.webs.delete(roomId);
      const r = this.roomById(roomId); if (r && !f) toast(`The web across the <b>${r.label()}</b>'s door is cut: its beasts are back at work`, 'good', 3200);
      this.ranch.emit('room-unwebbed', { room: roomId });
    }
    if (!f) return;
    f.piles.parent?.remove(f.piles);
    f.piles.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    f.flies?.dispose();
    this.fouls.delete(roomId);
    const r = this.roomById(roomId); if (r) { r.use.dirt = 0; toast(`The <b>${r.label()}</b> is clean: its machines are back to full speed`, 'good', 3200); }
    this.ranch.emit('room-cleaned', { room: roomId });
  }
}
