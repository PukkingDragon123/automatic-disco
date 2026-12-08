// THE SPLICE SEQUENCE (src/scenes): what the lever runs. The pairing is booked first through Ranch.pair (the real
// rules: both may breed, a Breeding Pen exists; the vials come out of the stores at the mating); a refused booking
// still plays as a DRY RUN with the reason on the run sheet. Then, on one timeline:
//   0.0  the lever is pulled, the camera flies to the rig       0.7  the cradles' jaws snap shut (dust, a slam, shake)
//   1.3  the gantry arms swing over the parents, needles down    2.4  the samples are drawn (they flinch; red pulses up the hoses)
//   3.4  the vials ride the rail into the drum, one by one       4.6  the drum spins, the injector strikes (arcs), fluid runs to the tank
//   6.8  to the tank: the embryo (the forecast's likeliest litter) grows in the fluid, bubbling, sloshing
//  12.0  to the nest: the tank drains, the glass lifts, the newborn drops onto the straw: a puff, a squash, its eyes open
import * as THREE from 'three';
import type { SpliceLab } from './lab';
import { SHOTS } from './lab';
import { AT } from './room';
import { Beast3D } from './beast3d';
import { designOf } from '../beasts/pheno';
import { archetypeOf } from '../beasts/archetypes';
import { AGE } from '../beasts/age';
import { scSfx } from './sounds';
import { uiSfx } from '../ui/kit/sound';

const BIRTH: [number, number, number][] = [[0, 0.62, 1.3], [0.09, 0.8, 1.14], [0.19, 1.14, 0.93], [0.3, 0.96, 1.02], [0.45, 1, 1]];
const sm = (u: number) => u * u * (3 - 2 * u);
const seg = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
function curve(K: [number, number, number][], s: number): [number, number] {
  if (s <= K[0][0]) return [K[0][1], K[0][2]];
  for (let i = 0; i < K.length - 1; i++) if (s <= K[i + 1][0]) { const u = sm((s - K[i][0]) / (K[i + 1][0] - K[i][0])); return [K[i][1] + (K[i + 1][1] - K[i][1]) * u, K[i][2] + (K[i + 1][2] - K[i][2]) * u]; }
  return [1, 1];
}
export const SPLICE_END = 15.5;

export function runSplice(L: SpliceLab) {
  const A = L.beast(0), B = L.beast(1), room = L.room, st = L.st;
  if (!A || !B) { uiSfx('error', 0.5); L.note('Clamp two parents in the cradles first (click a cradle)', 'err'); return null; }
  // book it through the game
  const why = L.R.pair(A.id, B.id, L.vials);
  L.err = why; L.booked = why ? null : `${A.name} x ${B.name}`;
  L.note(why ? `DRY RUN: ${why}` : `Booked: ${A.name} and ${B.name} go to the Breeding Pen`, why ? 'err' : 'ok');
  L.hideBanner();
  if (L.kid) { L.kid.root.removeFromParent(); L.kid.dispose(); L.kid = null; }
  const kidG = L.kidGenome;
  const lever = room.lever, glass = room.glass, injector = room.injector, drum = room.drum;
  const inj0 = injector?.position.clone() ?? null, glassY = glass?.position.y ?? 0;
  const vialsAt = L.vials.map((v, i) => ({ v, i }));
  const drumAt = new THREE.Vector3(AT.rig.x - 0.42, 1.25, AT.rig.z + 0.2);
  let t = 0, kid: Beast3D | null = null;
  const fired = new Set<string>();
  const at = (k: string, when: number, fn: () => void) => { if (t >= when && !fired.has(k)) { fired.add(k); fn(); } };
  const backs = [0, 1].map((i) => { const b = L.parents[i]; const bx = b?.bounds(); return new THREE.Vector3(AT.cradle[i].x, bx ? bx.max.y + 0.05 : 1.4, AT.cradle[i].z); });
  const eyeGlow = (b: Beast3D, col: number, k: number) => b.eyeGlow(st.camera, col, k, 0.3);
  L.spliceProg = 0; L.growK = 0;
  return {
    update(dt: number): boolean {
      t += dt;
      // ---- 0: the lever
      at('lever', 0, () => { scSfx('clank', 0.8); scSfx('alarm', 0.4); void st.fly(SHOTS.splice, 1.1); L.station = 'splice'; room.shake(AT.console, 1.5); });
      if (lever) lever.rotation.x = t < 0.35 ? -sm(seg(t, 0, 0.25)) * 1.1 : -1.1 * (1 - sm(seg(t, 1.6, 2.2)));
      // ---- 0.7: clamps
      at('clamp', 0.7, () => {
        for (let i = 0; i < 2; i++) { room.cradle[i].set(true); room.shake(AT.cradle[i], 2.5); st.fx.burst(AT.cradle[i].x, 0.42, AT.cradle[i].z, 18, 0x9a968a, { speed: 0.9, up: 0.5, size: 1.4, life: 0.6, spread: 1 }); }
        scSfx('slam', 1); st.kick(0.45);
        for (const b of L.parents) if (b) b.squash = [0.9, 1.06];
      });
      if (t > 0.7 && t < 1.2) for (const b of L.parents) if (b) { const u = seg(t, 0.7, 1.2); b.squash = [0.9 + 0.1 * u, 1.06 - 0.06 * u]; }
      // ---- 1.3: arms over the parents, needles down, the draw
      if (t > 1.3 && t < 3.6) {
        for (let i = 0; i < 2; i++) {
          const p = backs[i].clone(), down = sm(seg(t, 1.9, 2.4)) - sm(seg(t, 2.9, 3.4));
          p.y += 0.9 - 0.85 * down; room.arm[i].reach(p);
        }
      }
      at('draw', 2.4, () => {
        scSfx('squelch', 0.9);
        for (let i = 0; i < 2; i++) { const b = L.parents[i]; if (b) b.squash = [0.94, 1.03]; room.armHose[i].pulse(0xff5040, 1.1); st.fx.burst(backs[i].x, backs[i].y, backs[i].z, 10, 0xff6040, { glow: true, speed: 0.6, size: 1.6, life: 0.5 }); }
        L.holo?.par[0].flash(); L.holo?.par[1].flash();
      });
      at('draw2', 2.7, () => { for (const b of L.parents) if (b) b.squash = [1, 1]; for (let i = 0; i < 2; i++) room.armHose[i].pulse(0xff5040, 1.1); });
      // ---- 3.4: arms to the rig, vials down the rail into the drum
      if (t > 3.4 && t < 6.6) {
        for (let i = 0; i < 2; i++) room.arm[i].reach(new THREE.Vector3(AT.rig.x + (i ? 0.55 : -0.55), 1.55 + Math.sin(t * 6 + i) * 0.04, AT.rig.z + 0.25));
      }
      vialsAt.forEach(({ v, i }) => {
        const t0 = 3.4 + i * 0.45, k = sm(seg(t, t0, t0 + 0.5));
        const o = L.vialObj(v); if (!o || t < t0) return;
        const rail = L.railAt(i);
        if (k < 1) o.goal.copy(rail).lerp(drumAt, k); else o.goal.copy(drumAt).setY(drumAt.y - sm(seg(t, t0 + 0.5, t0 + 0.8)) * 0.3);
        at('vial' + i, t0 + 0.5, () => { scSfx('clink', 0.8); st.fx.burst(drumAt.x, drumAt.y, drumAt.z, 6, 0x8ff4d8, { glow: true, speed: 0.4, size: 1.4, life: 0.4 }); });
      });
      if (drum) drum.rotation.y += dt * (t > 3.4 && t < 6.6 ? 9 * sm(seg(t, 3.4, 4.0)) * (1 - sm(seg(t, 6.0, 6.6))) : 0);
      if (injector && inj0) injector.position.x = inj0.x + (t > 4.6 && t < 6.4 ? Math.sin((t - 4.6) * 7) * 0.32 : 0);
      if (t > 4.6 && t < 6.4) {
        L.spliceProg = seg(t, 4.6, 6.3);
        if (Math.floor(t * 8) !== Math.floor((t - dt) * 8)) {
          const a = new THREE.Vector3(AT.rig.x + (inj0?.x ?? 0.18) + (injector ? injector.position.x - (inj0?.x ?? 0) : 0), 1.1, AT.rig.z + 0.2), b = a.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.15, (Math.random() - 0.5) * 0.3));
          st.fx.arc(a, b, 0.12, 0x8ff4ff, 0.3); scSfx('zap', 0.35);
        }
      }
      at('inject', 4.6, () => { if (L.holo) L.holo.kid.explodeGoal = 0; scSfx('hiss', 0.7); for (let k = 0; k < 4; k++) room.ropes[4 + (k % 3)]?.pulse(0x5ef0d0, 1.4 + k * 0.2); room.ropes[2].pulse(0x5ef0d0, 1.2); room.ropes[3].pulse(0x5ef0d0, 1.2); });
      at('inject2', 5.4, () => { for (let k = 0; k < 3; k++) room.ropes[4 + k]?.pulse(0x5ef0d0, 1.3); scSfx('pulse', 0.6); });
      // ---- 6.8: the tank
      at('tank', 6.8, () => {
        void st.fly(SHOTS.incubate, 1.2); L.station = 'incubate';
        for (let i = 0; i < 2; i++) { room.cradle[i].set(false); room.arm[i].rest(); }
        for (const o of vialsAt) { const vo = L.vialObj(o.v); if (vo) vo.m.visible = false; }
        if (kidG) { kid = new Beast3D(designOf(kidG, { grown: 0 }), { fit: 1.15 }); kid.pos.set(AT.incubator.x, 0, AT.incubator.z); kid.floor = 0.9; kid.yaw = -0.4; kid.grow = 0.05; st.scene.add(kid.root); L.kid = kid; }
        room.vat.bubbles = 2.5; room.vat.slosh(0.25, 0.15); scSfx('bubble', 0.8);
        L.mon.grow.show(); room.tankLight.intensity = 26;
      });
      if (t > 6.8 && t < 12) {
        L.growK = seg(t, 7.2, 11.6);
        if (kid) { const pulse = 1 + Math.sin(t * 7) * 0.03; kid.grow = (0.08 + 0.55 * sm(L.growK)) * pulse; kid.floor = 0.9 + Math.sin(t * 1.3) * 0.05; kid.yaw = -0.4 + Math.sin(t * 0.7) * 0.3; }
        if (Math.floor(t * 1.6) !== Math.floor((t - dt) * 1.6)) { room.vat.slosh((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.12); scSfx('bubble', 0.35); }
        room.tankLight.intensity = 20 + Math.sin(t * 9) * 6;
      }
      at('grow', 8.6, () => scSfx('grow', 0.6));
      // ---- 12: the birth
      at('drain', 12, () => { void st.fly(SHOTS.birth, 1.3); L.station = 'birth'; room.vat.goal = 0.02; scSfx('splash', 0.8); scSfx('hiss', 0.6); room.vat.slosh(0.4, -0.3); });
      if (glass) glass.position.y = glassY + sm(seg(t, 12.4, 13.2)) * 2.3 * (1 - sm(seg(t, SPLICE_END - 0.8, SPLICE_END)));
      at('lift', 12.4, () => { scSfx('chain', 0.8); scSfx('creak', 0.6); });
      if (kid && t > 12.6) {
        const k = seg(t, 12.6, 13.25), a = new THREE.Vector3(AT.incubator.x, 0.55, AT.incubator.z), b = new THREE.Vector3(AT.nest.x, 0.3, AT.nest.z);
        if (k < 1) { kid.pos.lerpVectors(a, b, sm(k)); kid.floor = a.y + (b.y - a.y) * k + Math.sin(k * Math.PI) * 0.7; kid.yaw = -0.4 + k * 0.1; }
        else { kid.pos.copy(b); kid.floor = b.y; kid.yaw = -0.3; }
      }
      at('land', 13.25, () => {
        scSfx('puff', 1); scSfx('birth', 0.9); uiSfx('thudLight', 0.6);
        const p = new THREE.Vector3(AT.nest.x, 0.4, AT.nest.z);
        st.fx.burst(p.x, p.y, p.z, 26, 0xd8c890, { speed: 1.3, up: 0.9, size: 1.6, life: 0.9, spread: 1 });
        st.fx.burst(p.x, p.y + 0.4, p.z, 18, 0xfff0c0, { glow: true, speed: 1.2, up: 1.4, size: 2, life: 0.9 });
        st.kick(0.25);
      });
      if (kid && t >= 13.25) { kid.squash = curve(BIRTH, t - 13.25); kid.look.yaw = 0.6 * sm(seg(t, 13.9, 14.4)); kid.look.pitch = 0.3 * sm(seg(t, 13.9, 14.4)); }
      if (kid) eyeGlow(kid, 0xfff2a0, t > 13.9 && t < 14.9 ? 1 - seg(t, 14.3, 14.9) : 0);
      at('eyes', 13.9, () => {
        scSfx('pulse', 0.5);
        const arch = kidG ? archetypeOf(kidG) : null;
        L.showBanner(arch ? arch.name.toUpperCase() : 'A NEW LINEAGE', why ? `DRY RUN · ${why.toUpperCase()}` : `PROJECTED LITTER · BOOKED FOR THE BREEDING PEN`, !!why, 5200);
        L.mon.lin.show();
      });
      at('refill', SPLICE_END - 0.8, () => { room.vat.goal = 0.86; room.vat.bubbles = 0.4; room.tankLight.intensity = 14; });
      if (t >= SPLICE_END) {
        L.spliceProg = 0; if (L.holo) L.holo.kid.explodeGoal = 1;
        for (const o of vialsAt) { const vo = L.vialObj(o.v); if (vo) vo.m.visible = true; }
        if (!why) { L.vials = []; L.place(); }
        L.note(why ? `Dry run done: ${why}` : `Booked. ${A.name} and ${B.name} walk to the Breeding Pen; the litter is due ${Math.round(AGE.gestation / 60)} min after they mate.`, why ? 'err' : 'ok');
        return false;
      }
      return true;
    },
    dispose() { if (L.holo) L.holo.kid.explodeGoal = 1; if (glass) glass.position.y = glassY; if (injector && inj0) injector.position.copy(inj0); room.vat.goal = 0.86; for (let i = 0; i < 2; i++) { room.cradle[i].set(false); room.arm[i].rest(); } },
  };
}
