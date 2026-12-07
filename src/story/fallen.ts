// TEO'S STORM (V9 2.2, the story/fallen.ts template; scripted, once). The storm comes; Teo Barrera, the only other
// person on the planet, walks out into it to lash things down 41 metres from the wreck. Unit 07 is told to stay with
// the beasts. The lightning walks across the flats and takes him at the mast. His last words come over the radio;
// then black, rain, and a decision about where he rests. Teo is built on the shared human builder (src/limbo/human,
// his def in social/guide.ts); while the scene plays, the camp's own Teo stands down and his stand-in walks it.
// R2 (onboard) moves the beat to the pen roof, the forced carry-in and his three last lines (V9 2.2).
import * as THREE from 'three';
import { ensureGBuffer } from '../gfx/gbuf';
import type { Cinema } from '../game/cinema';
import type { EventDef, EvCtx } from './events';
import { spot } from './events';
import * as E from './effects';
import { anyG, pick, itemName } from '../research/util';
import { buildHuman } from '../limbo/human/model';
import { GUIDE_DEF, GUIDE_ID } from '../social/guide';
import { flashlight } from '../ui/cineCast';

const V3 = THREE.Vector3;
type V = THREE.Vector3;
interface Walker { name: string; readonly x: number; readonly z: number; root: THREE.Object3D | null; dead: boolean; go(x: number, z: number, face: V): void; die(from: V): void; tick(dt: number): void }
/** the relay mast: a lattice tower with a dish, a junction box and an aircraft lamp */
function relayMast() {
  const g = new THREE.Group(), m = (c: number) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const steel = m(0x5f6261), dark = m(0x2b2e31), olive = m(0x4d5038), red = m(0xb8382e);
  const H = 9;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, H, 0.09), steel); leg.position.set(sx * 0.45, H / 2, sz * 0.45); leg.rotation.set(sz * 0.03, 0, -sx * 0.03); g.add(leg); }
  for (let k = 0; k < 7; k++) { const y = 0.6 + k * 1.25, w = 0.9 - k * 0.04; for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w * 1.4, 0.05, 0.05), dark); b.position.y = y; b.rotation.set(0, r, 0.6); g.add(b); } const ring = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, w), steel); ring.scale.set(1, 1, 1); ring.position.y = y; (ring.material as THREE.Material) = steel; g.add(ring); }
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.25, 0.3, 10), m(0xc3bdab)); dish.rotation.x = Math.PI / 2.6; dish.position.set(0, H - 1.1, 0.55); g.add(dish);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.35), olive); box.position.set(0, 1.1, 0.62); g.add(box);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.37), red); band.position.set(0, 1.4, 0.62); g.add(band);
  const lampM = new THREE.MeshBasicMaterial({ color: 0xff4030 }); const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), lampM); lamp.position.y = H + 0.1; lamp.userData.keep = true; g.add(lamp);
  const light = new THREE.PointLight(0xff4030, 3, 10); light.position.y = H + 0.2; g.add(light);
  const fire = new THREE.PointLight(0xff7a30, 0, 16); fire.position.set(0, H - 1, 0); g.add(fire);
  return { g, lamp: lampM, light, fire, H };
}
/** a memorial: two cairns of stacked stones with a strip of hull plate between them (the grave marker until R3's
 *  Blender grave lands) */
export function memorial() {
  const g = new THREE.Group(), stone = new THREE.MeshLambertMaterial({ color: 0x6d6a62, flatShading: true }), plate = new THREE.MeshLambertMaterial({ color: 0x8d8f8a, flatShading: true });
  for (const sx of [-0.7, 0.7]) for (let k = 0; k < 4; k++) { const s = 0.42 - k * 0.08; const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), stone); r.position.set(sx + (k % 2 ? 0.04 : -0.03), 0.2 + k * 0.28, (k % 2) * 0.03); r.rotation.set(k, k * 2, 0); g.add(r); }
  const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.06), plate); p.position.set(0, 0.45, 0.25); p.rotation.x = -0.25; g.add(p);
  return g;
}

/** Teo as the scene's walker: the shared builder's model, walked by the scene itself (the camp's Teo hides) */
function teoWalker(st: EvCtx['st'], scene: THREE.Object3D, x0: number, z0: number): Walker {
  let root: THREE.Object3D, upd: (dt: number, sp: number) => void, die: (from: V) => void;
  const m = buildHuman(GUIDE_DEF, { scale: 1 });
  root = m.root; upd = (dt, sp) => m.update(dt, { speed: sp } as never); die = (from) => m.die('lightning', from, 6);
  scene.add(root); ensureGBuffer(root); st.props.push(root);
  let x = x0, z = z0, yaw = 0, goal: [number, number] | null = null, face: V | null = null;
  root.position.set(x, st.ground(x, z), z);
  const w: Walker = {
    name: GUIDE_DEF.name, get x() { return x; }, get z() { return z; }, root, dead: false,
    go(gx, gz, f) { goal = [gx, gz]; face = f; },
    die(from) { this.dead = true; die(from); },
    tick(dt) {
      let sp = 0;
      if (!this.dead && goal) { const dx = goal[0] - x, dz = goal[1] - z, d = Math.hypot(dx, dz); if (d > 0.15) { sp = Math.min(1.8, d * 2); x += (dx / d) * sp * dt; z += (dz / d) * sp * dt; yaw = Math.atan2(dx, dz); } else if (face) yaw = Math.atan2(face.x - x, face.z - z); }
      root.position.set(x, st.ground(x, z), z); root.rotation.y = yaw; upd(dt, sp);
    },
  };
  return w;
}

export const FALLEN: EventDef = {
  id: 'fallen', title: 'THE STORM', kicker: 'IN MEMORIAM', once: true,
  weight: () => 0,
  setup: (x) => {
    x.data.ids = [GUIDE_ID];
    x.data.names = [GUIDE_DEF.name];
    // the mast: 41 m out, on open ground away from the works
    const P = x.st.pod(); let best = 0, bs = -1e9;
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, q = spot(x.st, P, a, 41, 0); const s = -Math.abs(q.y - P.y) * 2 - E.buildings(x.g).filter((b) => Math.hypot(b.x - q.x, b.z - q.z) < 8).length * 5; if (s > bs) { bs = s; best = a; } }
    x.data.a = best;
    x.data.mastAt = spot(x.st, P, best, 41, 0);
  },
  async cine(c: Cinema, x: EvCtx) {
    const { st, g } = x, G = anyG(g), P = st.pod(), M: V = x.data.mastAt, a: number = x.data.a;
    const scene = G.world.scene as THREE.Scene;
    const mast = relayMast(); mast.g.position.copy(M); mast.g.rotation.y = a + Math.PI; scene.add(mast.g); ensureGBuffer(mast.g); st.props.push(mast.g);
    // the colony's own lowpix relay mast (src/colony/models.ts, tools/lowpix/st_relay.json) replaces the stand-in tower
    void import('../colony/models').then(async (mm) => {
      const r = await mm.lowpixModel?.('st_relay', { height: mast.H + 0.6, origin: 'ground' });
      if (!r) return;
      for (const ch of mast.g.children) if ((ch as THREE.Mesh).isMesh && !ch.userData.keep) ch.visible = false;
      mast.g.add(r);
    }).catch(() => { /* the stand-in stays */ });
    G.climate?.force?.(null, 'storm');
    const start = spot(st, P, a, 4, 0), dir = new V3(Math.sin(a), 0, Math.cos(a));
    // the camp's Teo stands down while his stand-in walks the scene
    const live = G.guide?.model?.root as THREE.Object3D | undefined;
    const from = live ? new V3(G.guide.x, 0, G.guide.z) : start;
    if (live) { live.visible = false; c.onEnd(() => { live.visible = !x.data.dead; }); }
    const T: Walker = teoWalker(st, scene, from.x, from.z);
    // the decision console comes after the death: the sim must run while he walks out
    const wasPaused = G.paused; G.paused = false; c.onEnd(() => { G.paused = wasPaused; });
    const lights: THREE.SpotLight[] = [];
    if (T.root) { try { const f = flashlight(); T.root.add(f.g); f.g.position.set(0.25, 1.15, 0.25); f.light.intensity = 9; f.light.distance = 18; lights.push(f.light); ensureGBuffer(f.g); st.props.push(f.g); } catch { /* prop */ } }
    const goal = new V3(M.x - dir.x * 2.2, 0, M.z - dir.z * 2.2);
    c.task((dt, t) => { lamp(mast, t); T.tick(dt); });
    const rain = c.loop('night', 0.9);
    // 1. the wreck in the storm
    c.cam.cut(spot(st, P, a + 2.6, 15, 3.5), P.clone().setY(P.y + 2), 42);
    await c.fade(0, 1.4);
    c.stamp(`22:40 · THE STORM · THE MAST 41 M FROM THE WRECK`, true);
    c.cam.move({ pos: spot(st, P, a + 2.2, 9, 2.4), look: P.clone().setY(P.y + 1.4), dur: 7, ease: 'inOut' });
    await c.say(`Seven, the wind's taking the guy lines off the mast. I'm going to lash it down.`, { who: 'TEO', style: 'radio', pitch: 0.82 });
    await c.say('Wind is at ninety. Wait for the cell to pass.', { who: 'UNIT 07', style: 'plain' });
    await c.say(`It won't wait for us. Stay with the beasts. Twenty minutes.`, { who: 'TEO', style: 'radio', pitch: 0.8 });
    // 2. he walks out
    T.go(goal.x, goal.z, M);
    c.cam.track(() => ({ pos: new V3(T.x - dir.x * 4.5 + dir.z * 1.6, st.ground(T.x, T.z) + 2.0, T.z - dir.z * 4.5 - dir.x * 1.6), look: new V3(T.x + dir.x * 6, st.ground(T.x, T.z) + 1.3, T.z + dir.z * 6) }), 3);
    await c.wait(1.5);
    c.flash('#dfe8ff', 0.3, 0.7); c.sfx('boom', 0.6, 0.7);
    await c.say('Six years of these. They always sound closer than they are.', { who: 'TEO', style: 'radio', pitch: 0.8 });
    await c.until(() => Math.hypot(goal.x - T.x, goal.z - T.z) < 0.6, 30);
    // 3. at the mast
    c.cam.track(null);
    c.cam.cut(spot(st, M, a + Math.PI + 0.7, 5.5, 1.5), M.clone().setY(M.y + 1.4), 40);
    c.cam.move({ pos: spot(st, M, a + Math.PI + 0.5, 4.2, 1.2), dur: 8, ease: 'inOut' });
    await c.say(`Rope's on. One more knot.`, { who: 'TEO', style: 'radio', pitch: 0.82 });
    c.flash('#dfe8ff', 0.25, 0.6); c.sfx('boom', 0.7, 0.6); c.cam.shake(0.2, 0.6);
    await c.say('The strikes are walking toward you. Come back. Now.', { who: 'UNIT 07', style: 'plain' });
    await c.say(`Got it. Got it. Coming.`, { who: 'TEO', style: 'radio', pitch: 0.86 });
    // 4. the strike
    c.cam.cut(spot(st, M, a + Math.PI - 0.4, 14, 2.2), M.clone().setY(M.y + 3.5), 46);
    await c.wait(0.9);
    c.flash('#ffffff', 0.9, 1); c.sfx('boom', 1.4, 0.5); c.sfx('impact', 1, 0.6); c.cam.shake(0.9, 1.4);
    mast.fire.intensity = 14;
    T.dead = true; T.die(M.clone().setY(M.y + 8)); x.data.dead = true;
    for (const l of lights) l.intensity = 0;
    G.fx?.burst?.(M.x, M.y + mast.H, M.z, 80, 0xfff0c0, { glow: true, speed: 6, up: 2, size: 3, life: 1.2, grav: 6 });
    c.task(() => { if (Math.random() < 0.5) G.fx?.burst?.(M.x + (Math.random() - 0.5), M.y + mast.H - 1 + Math.random(), M.z + (Math.random() - 0.5), 2, 0xff8030, { glow: true, speed: 0.6, up: 2.5, size: 4, life: 1, grav: -1 }); });
    rain.set(0.25);
    await c.wait(1.6);
    st.keep({ pos: spot(st, M, a + Math.PI - 0.55, 11, 2.2), look: M.clone().setY(M.y + 1.1), fov: 46 });
    await c.wait(0.8);
    // 5. silence; the push-in; his last words over the radio
    c.cam.move({ pos: spot(st, M, a + Math.PI - 0.25, 6, 1.0), look: M.clone().setY(M.y + 0.6), fov: 34, dur: 9, ease: 'inOut' });
    await c.wait(1.6);
    c.sfx('static', 0.5);
    await c.say(`Seven...`, { who: 'TEO', style: 'radio', pitch: 0.76, hold: 0.8 });
    await c.say(`...keep them fed. They'll work for you if you keep them fed.`, { who: 'TEO', style: 'radio', pitch: 0.74, hold: 1.2 });
    await c.say(`You were always going to be fine.`, { who: 'TEO', style: 'radio', pitch: 0.72, hold: 1.2 });
    c.sfx('static', 0.35);
    await c.wait(2.0);
    // 6. black, rain, the card
    await c.fade(1, 2.0);
    rain.set(0.6);
    await c.card('TEO BARRERA', 'SURVEY LEAD · UNAA PATHFINDER', 'HE TAUGHT US', 4.6, 'IN MEMORIAM');
    rain.set(0);
    await c.wait(0.6);
    await c.fade(0, 1.2);
  },
  brief: () => `Teo Barrera is dead at the mast. The colony is yours now.`,
  options: (x) => [
    { key: 'bury', label: 'BURY HIM BY HIS CAMP', plus: ['Morale +20', 'A grave by his fire'], minus: ['Nothing recovered'], run: (f) => { E.morale(f, 20); const m = memorial(), G = anyG(x.g), at = G.guide ? { x: G.guide.x + 2, z: G.guide.z + 2 } : { x: x.st.pod().x + 3, z: x.st.pod().z + 3 }; m.position.set(at.x, x.st.ground(at.x, at.z), at.z); G.world.scene.add(m); return 'A cairn by the cold fire, and his goggles hung on the marker.'; } },
    { key: 'salvage', label: 'KEEP HIS TOOLS', plus: [`+6 ${itemName(pick('circuit'))}, +2 ${itemName(pick('motor'))}`, 'Robotics mastery'], minus: ['Morale -15'], run: (f) => { E.items(f, { [pick('circuit')]: 6, [pick('motor')]: 2 }); E.xp(f, 'robotics', 40); E.morale(f, -15); return 'His tool belt is on the bench now. Nobody touches it but you.'; } },
  ],
};

function lamp(m: ReturnType<typeof relayMast>, t: number) { const on = Math.floor(t * 1.2) % 2 === 0; m.lamp.color.setHex(on ? 0xff4030 : 0x3a0c08); m.light.intensity = on ? 3 : 0; }

/** the death itself, through the social layer (Teo) and the colony (anyone it still keeps on the ground) */
export function killTeammates(g: unknown, ids: string[]) {
  const G = anyG(g as never);
  if (ids.includes(GUIDE_ID) && G.guide) { try { G.guide.model.root.visible = false; G.guide.dead = true; } catch (e) { console.error('teo', e); } }
  for (const tm of (G.colony?.teammates ?? []) as any[]) {
    if (!tm || tm.alive === false) continue;
    try { if (typeof tm.kill === 'function') tm.kill('lightning'); else { tm.alive = false; tm.dead = true; } } catch (e) { console.error('teammate', e); }
  }
  G.emit?.('teammates-dead', { ids, how: 'lightning' });
}
