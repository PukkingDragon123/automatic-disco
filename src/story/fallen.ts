// TEO'S STORM (V9 2.2; scripted, once; story/teo.ts starts it after "the beast hauls", 0:40 at the latest). The storm
// that has been building since he started coughing breaks over the pens. Teo climbs onto the pen roof to lash the
// sheeting down; the lightning takes the roof and the roof takes him. Unit 07 cannot walk: its carrier drone has to
// bring him in (the FORCED CARRY: hold SPACE or the mouse to lift faster; it always arrives). At the pod, his three
// last lines; then black, rain, and his grave by the pens. Nothing is chosen and nothing is paid (V9: no item
// decision). Teo is the shared human builder's model (src/limbo/human, his def in social/guide.ts); while the scene
// plays the camp's own Teo stands down and his stand-in plays it.
//   FALLEN (EventDef, noChoice)    placeGrave(g, at) -> the grave (Blender pieces: a hull panel, struts, stones)
//   killTeammates(g, ids)          the death itself (Teo stops; 'teammates-dead')
//   body[data-fallen]              the scene's beat while it plays: storm, strike, carry, lines, grave (tests, the HUD)
import * as THREE from 'three';
import { ensureGBuffer } from '../gfx/gbuf';
import type { Cinema } from '../game/cinema';
import type { EventDef, EvCtx } from './events';
import { spot } from './events';
import { anyG } from '../research/util';
import { buildHuman } from '../limbo/human/model';
import { GUIDE_DEF, GUIDE_ID } from '../social/guide';
import { flashlight } from '../ui/cineCast';
import { placeGlb, glbInfo } from '../models/glb';
import { roomsOf } from '../rooms/system';
import { boundsOf } from '../rooms/grid';
import { WALL_H } from '../rooms/render/common';
import { POD_R, HULL_TOP } from '../colony/podModel';
import { ambBed } from '../audio/audio';

const V3 = THREE.Vector3;
type V = THREE.Vector3;

/** the pen Teo dies on: a pen or barn first, else any finished room, else open ground 12 m from the pod */
export function penSpot(g: unknown, P: V): { x: number; z: number; w: number; d: number; room: number | null } {
  try {
    const R = roomsOf(g as never), list = R?.set.list ?? [];
    const pick = list.find((r) => r.type === 'pen' || r.type === 'barn') ?? list.find((r) => r.enclosed) ?? list[0];
    if (pick) { const b = boundsOf(pick.outline); return { x: b.cx, z: b.cz, w: b.w, d: b.d, room: pick.id }; }
  } catch { /* no rooms */ }
  return { x: P.x + 9, z: P.z + 8, w: 4, d: 4, room: null };
}

/** Teo's grave: a hull panel off the Pathfinder planted as the headstone, two struts lashed as a cross, a ring of
 *  wreck stones (all Blender models: models/v9/wreck_*.glb). Returned group stands at (x, z) */
export function placeGrave(g: unknown, at: { x: number; z: number }): THREE.Group {
  const G = anyG(g as never), y = G.world.surfaceY(at.x, at.z);
  const root = new THREE.Group(); root.name = 'teo-grave'; root.position.set(at.x, y, at.z); root.userData.teoGrave = true;
  // dug ground: nothing grows through the grave
  try { const F = G.world.flora, cut: number[] = []; F.near(at.x, at.z, 1.7, (i: number) => { cut.push(i); }); for (const i of cut) F.remove(i); } catch { /* no flora */ }
  // the marker made for him (grave.py: mound, stone ring, the named panel, the lashed cross), else wreck pieces
  if (glbInfo('grave_teo')) placeGlb(root, 'grave_teo');
  else {
    placeGlb(root, 'wreck_panel', { x: 0, y: 0.05, z: -0.35, rx: -0.12, s: 0.42 });
    placeGlb(root, 'wreck_strut', { x: -0.15, y: 0.02, z: 0.05, rz: 0.08, s: 0.3 });
    placeGlb(root, 'wreck_strut', { x: 0.15, y: 0.6, z: 0.05, rz: Math.PI / 2, s: 0.18 });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; placeGlb(root, k % 2 ? 'wreck_shield_b' : 'wreck_shield', { x: Math.sin(a) * 0.9, y: 0, z: 0.45 + Math.cos(a) * 0.55, ry: a, s: 0.12 }); }
  }
  // his lamp lies at the foot of the grave, still on, turned up at the marker: the grave reads at night
  try { const f = flashlight(); f.g.position.set(0.05, 0.08, 0.95); f.g.rotation.set(0, Math.PI / 2, 0.5); f.light.intensity = 12; f.light.distance = 7; f.light.angle = 0.75; root.add(f.g); } catch { /* prop */ }
  G.world.scene.add(root); ensureGBuffer(root);
  return root;
}

/** a camera spot on bearing `a` (tried first) and distance `d` from `at`, `h` over the ground, that SEES `at`: not
 *  inside a room, a machine or the pod, and nothing of theirs between it and `at` (the scene plays wherever the
 *  colony built; a fixed offset ends up inside a drill). Tries bearings either side, then closer, then climbs.
 *  What `at` itself stands in or on (his pen, the pod by the hatch) does not block the view of it. */
export function clearSpot(st: EvCtx['st'], g: unknown, at: V, a: number, d: number, h: number): V {
  const G = anyG(g as never), P = st.pod();
  const boxes: { x0: number; z0: number; x1: number; z1: number; top: number }[] = [];
  try { for (const r of roomsOf(g as never)?.set.list ?? []) { const b = boundsOf(r.outline); boxes.push({ x0: b.x0 - 0.5, z0: b.z0 - 0.5, x1: b.x1 + 0.5, z1: b.z1 + 0.5, top: st.ground(b.cx, b.cz) + WALL_H + 2 }); } } catch { /* no rooms */ }
  for (const b of (G.factory?.buildings ?? []) as { x: number; z: number; fw?: number; fd?: number; dead?: boolean; def?: { w: number; d: number; h: number } }[]) {
    if (!b || b.dead) continue;
    const hw = (b.fw ?? b.def?.w ?? 2) / 2 + 0.5, hd = (b.fd ?? b.def?.d ?? 2) / 2 + 0.5;
    boxes.push({ x0: b.x - hw, z0: b.z - hd, x1: b.x + hw, z1: b.z + hd, top: st.ground(b.x, b.z) + (b.def?.h ?? 2) + 0.8 });
  }
  const pr = POD_R + 0.7; boxes.push({ x0: P.x - pr, z0: P.z - pr, x1: P.x + pr, z1: P.z + pr, top: P.y + HULL_TOP + 2.5 });
  const inBox = (b: (typeof boxes)[number], x: number, z: number) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
  const own = boxes.filter((b) => inBox(b, at.x, at.z));
  const ok = (c: V) => {
    if (boxes.some((b) => inBox(b, c.x, c.z) && c.y < b.top)) return false;
    for (let k = 1; k <= 10; k++) {
      const u = k / 11, x = c.x + (at.x - c.x) * u, y = c.y + (at.y - c.y) * u, z = c.z + (at.z - c.z) * u;
      if (boxes.some((b) => !own.includes(b) && inBox(b, x, z) && y < b.top)) return false;
    }
    return true;
  };
  for (const dd of [d, d * 0.75, d * 1.3]) for (const da of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, Math.PI]) {
    const c = spot(st, at, a + da, dd, h); if (ok(c)) return c;
  }
  return spot(st, at, a, d, h + 6);
}

/** Teo as the scene's stand-in: walked by the scene, killed by the roof, then lifted by the drone */
function teoActor(st: EvCtx['st'], scene: THREE.Object3D, x0: number, z0: number) {
  const m = buildHuman(GUIDE_DEF, { scale: 1 });
  const root = m.root; scene.add(root); ensureGBuffer(root); st.props.push(root);
  let x = x0, z = z0, y = st.ground(x0, z0), yaw = 0, goal: [number, number, number] | null = null;
  const T = {
    root, dead: false, carried: false, get x() { return x; }, get z() { return z; }, get y() { return y; },
    go(gx: number, gz: number, gy?: number) { goal = [gx, gz, gy ?? st.ground(gx, gz)]; },
    // the body goes to the ragdoll (limbo/entities/humanRagdoll) on the ground, not the flat floor it started on
    die(from: V, k = 2) {
      T.dead = true; m.rig.ragWorld = { ground: (gx: number, gz: number) => st.ground(gx, gz) }; m.die('lightning', from, k);
      // he is down when the flash clears: the fall runs its first 1.5 s at once (the ragdoll steps at most 3 frames
      // of physics per drawn frame, so on a slow machine it would still be folding when the camera comes close)
      const R = m.rig.ragdoll; if (R) for (let i = 0; i < 90; i++) R.step(1 / 60, m.rig.ragWorld);
    },
    /** move him; a ragdolled body keeps its world pose, so it is carried along (asleep: it lies as it fell while the
     *  drone lifts it, then lies down again where it is set) */
    set(px: number, py: number, pz: number) {
      const R = (m.rig as unknown as { ragdoll?: { active?: boolean; asleep?: boolean; pos?: Float32Array; prev?: Float32Array } | null }).ragdoll;
      if (R?.active && R.pos && R.prev) {
        const dx = px - x, dy = py - y, dz = pz - z;
        for (let i = 0; i + 2 < R.pos.length; i += 3) { R.pos[i] += dx; R.pos[i + 1] += dy; R.pos[i + 2] += dz; R.prev[i] += dx; R.prev[i + 1] += dy; R.prev[i + 2] += dz; }
        if (T.carried) R.asleep = true;
      }
      x = px; y = py; z = pz;
    },
    tick(dt: number) {
      let sp = 0;
      if (!T.dead && goal) { const dx = goal[0] - x, dz = goal[1] - z, d = Math.hypot(dx, dz); if (d > 0.12) { sp = Math.min(1.6, d * 2); x += (dx / d) * sp * dt; z += (dz / d) * sp * dt; yaw = Math.atan2(dx, dz); } y += (goal[2] - y) * Math.min(1, dt * 3); }
      else if (!T.carried && !goal) y = st.ground(x, z);
      root.position.set(x, y, z); root.rotation.y = yaw; m.update(dt, { speed: sp } as never);
    },
  };
  return T;
}

/** SPACE or a mouse button held, for the forced carry. Listening from when this module loads puts these listeners
 *  ahead of the cinema's own (game/cinema.ts swallows every key and click while a scene plays), so they still hear */
const hold = { key: false, ptr: false };
if (typeof addEventListener === 'function') {
  addEventListener('keydown', (e) => { if (e.key === ' ') hold.key = true; }, true);
  addEventListener('keyup', (e) => { if (e.key === ' ') hold.key = false; }, true);
  addEventListener('pointerdown', () => { hold.ptr = true; }, true);
  addEventListener('pointerup', () => { hold.ptr = false; }, true);
  addEventListener('blur', () => { hold.key = hold.ptr = false; });
}

/** the forced carry's prompt (the cinema's own UI has no input prompt): a machined label with a fill bar */
function carryPrompt() {
  const el = document.createElement('div');
  el.className = 'teo-carry';
  el.innerHTML = '<span class="k7-t16">HOLD [SPACE] · CARRY HIM IN</span><i><b></b></i>';
  const css = document.createElement('style');
  css.textContent = '.teo-carry{position:fixed;left:50%;bottom:22vh;transform:translateX(-50%);z-index:9500;display:flex;flex-direction:column;align-items:center;gap:8px;color:#ffe9b8;text-shadow:0 2px 0 #000;pointer-events:none}.teo-carry i{display:block;width:260px;height:10px;background:#1a1612;border:2px solid #6a5a40;box-shadow:0 2px 0 #000}.teo-carry b{display:block;height:100%;width:0;background:#ffb02a}.teo-carry.on b{background:#ffd27a}.teo-carry.on span{color:#fff6dc}';
  document.head.append(css); document.body.append(el);
  const bar = el.querySelector('b') as HTMLElement;
  return {
    get held() { return hold.key || hold.ptr; },
    set(k: number) { bar.style.width = Math.round(Math.max(0, Math.min(1, k)) * 100) + '%'; el.classList.toggle('on', hold.key || hold.ptr); },
    dispose() { el.remove(); css.remove(); },
  };
}

export const FALLEN: EventDef = {
  id: 'fallen', title: 'THE STORM', kicker: 'IN MEMORIAM', once: true, noChoice: true, big: true,
  weight: () => 0,
  setup: (x) => {
    x.data.ids = [GUIDE_ID];
    x.data.names = [GUIDE_DEF.name];
    const P = x.st.pod(), pen = penSpot(x.g, P);
    x.data.pen = pen;
    // the grave goes beside the pen, on the side toward the pod (he asked to see the pens)
    const dx = P.x - pen.x, dz = P.z - pen.z, d = Math.hypot(dx, dz) || 1;
    x.data.grave = { x: pen.x + (dx / d) * (Math.max(pen.w, pen.d) / 2 + 2.2), z: pen.z + (dz / d) * (Math.max(pen.w, pen.d) / 2 + 2.2) };
  },
  async cine(c: Cinema, x: EvCtx) {
    const { st, g } = x, G = anyG(g), P = st.pod();
    const pen = x.data.pen as ReturnType<typeof penSpot>, PEN = st.at(pen.x, pen.z);
    // the pen's own roof (rooms/render): eaves at the wall height, a 30 degree pitch over the short span
    const roofY = PEN.y + WALL_H, ridgeY = roofY + (Math.min(pen.w, pen.d) / 2) * Math.tan(Math.PI / 6);
    const a = Math.atan2(pen.x - P.x, pen.z - P.z);
    // where he climbs: the pen's wall on the pod side (the rect's edge along the bearing), a step outside it
    const ux = -Math.sin(a), uz = -Math.cos(a);
    const reach = Math.min(pen.w / 2 / Math.max(1e-3, Math.abs(ux)), pen.d / 2 / Math.max(1e-3, Math.abs(uz)));
    const edge = { x: pen.x + ux * (reach + 0.35), z: pen.z + uz * (reach + 0.35) };
    const scene = G.world.scene as THREE.Scene;
    const beat = (b: string) => { document.body.dataset.fallen = b; };
    beat('storm'); c.onEnd(() => { delete document.body.dataset.fallen; });
    G.climate?.force?.(null, 'storm');
    // the camp's Teo stands down while his stand-in plays the scene
    const live = G.guide?.model?.rig?.root as THREE.Object3D | undefined;
    const from = live ? new V3(G.guide.x, 0, G.guide.z) : spot(st, P, a, 5, 0);
    if (live) { live.visible = false; c.onEnd(() => { live.visible = !x.data.dead; }); }
    const T = teoActor(st, scene, from.x, from.z);
    const wasPaused = G.paused; G.paused = false; c.onEnd(() => { G.paused = wasPaused; });
    if (T.root) { try { const f = flashlight(); T.root.add(f.g); f.g.position.set(0.25, 1.15, 0.25); f.light.intensity = 8; f.light.distance = 16; ensureGBuffer(f.g); st.props.push(f.g); x.data.lamp = f.light; x.data.lampG = f.g; } catch { /* prop */ } }
    // the roof sheet that will come down: a Pathfinder hull panel (Blender) lashed over the pen's ridge
    const sheet = placeGlb(scene, 'wreck_panel', { x: pen.x, y: ridgeY + 0.12, z: pen.z, rx: -Math.PI / 2 + 0.08, ry: a, s: Math.max(0.5, Math.min(1.1, pen.w / 5)) });
    st.props.push(sheet);
    c.task((dt) => { T.tick(dt); });
    // the recorded rain bed (audio.ts ambBed: public/sfx/amb/rain) on the ambience bus, let go when the scene ends
    const bed = ambBed('sfx/amb/rain'); bed.set(0.9); c.onEnd(() => bed.stop());
    const rain = { set: (v: number) => bed.set(v) };
    // 1. the pens in the storm
    const view = (at: V, b: number, d: number, h: number) => clearSpot(st, g, at, b, d, h);
    const L1 = PEN.clone().setY(PEN.y + 1.5), L2 = PEN.clone().setY(PEN.y + 1.8);
    c.cam.cut(view(L1, a + 2.4, 16, 4), L1, 44);
    await c.fade(0, 1.4);
    c.stamp('THE STORM · THE PENS', true);
    c.cam.move({ pos: view(L2, a + 2.1, 10, 3), look: L2, dur: 7, ease: 'inOut' });
    await c.say(`The pen roof is lifting. If it goes, the beasts go with it.`, { who: 'TEO', style: 'plain', pitch: 0.8 });
    await c.say('WIND 90. YOUR OXYGEN READS 31 PERCENT.', { who: 'UNIT 07', style: 'plain' });
    await c.say(`It always reads low. Hold the light on me.`, { who: 'TEO', style: 'plain', pitch: 0.8 });
    // 2. he climbs to the roof edge
    T.go(edge.x, edge.z, roofY - 0.2);
    const EAVE = st.at(edge.x, edge.z, roofY - PEN.y + 1), cc = view(EAVE, a + Math.PI - 0.38, 5.4, roofY - PEN.y + 2.2);
    const cox = cc.x - EAVE.x, coz = cc.z - EAVE.z, coy = cc.y - (roofY - 0.2);
    c.cam.track(() => ({ pos: new V3(T.x + cox, T.y + coy, T.z + coz), look: new V3(T.x, T.y + 1.2, T.z) }), 3);
    await c.wait(1.2);
    c.flash('#dfe8ff', 0.3, 0.7); c.sfx('boom', 0.6, 0.7);
    await c.say(`Six years of these. They always sound closer than they are.`, { who: 'TEO', style: 'plain', pitch: 0.8 });
    await c.until(() => Math.abs(T.y - (roofY - 0.2)) < 0.3, 8);
    await c.say(`Rope's on. One more knot.`, { who: 'TEO', style: 'plain', pitch: 0.82 });
    // 3. the strike: the roof comes down on him
    c.cam.track(null);
    const L3 = new V3((PEN.x + edge.x) / 2, PEN.y + 2.5, (PEN.z + edge.z) / 2);
    c.cam.cut(view(L3, a + Math.PI - 0.5, 12, 2.4), L3, 46);
    await c.wait(0.8);
    c.flash('#ffffff', 0.9, 1); c.sfx('boom', 1.4, 0.5); c.sfx('impact', 1, 0.6); c.cam.shake(0.9, 1.4);
    G.fx?.burst?.(pen.x, ridgeY + 0.5, pen.z, 70, 0xfff0c0, { glow: true, speed: 6, up: 2, size: 3, life: 1.2, grav: 6 });
    // under the flash he comes off the eaves onto the ground outside the wall and goes limp there; the sheet slides
    // off the ridge after him and comes to rest against the wall at his side
    const fx = edge.x + ux * 1.2, fz = edge.z + uz * 1.2;
    T.go(fx, fz); T.set(fx, st.ground(fx, fz), fz); T.tick(0);
    T.die(new V3(pen.x, st.ground(fx, fz) + 2.5, pen.z)); x.data.dead = true;
    if (x.data.lamp) (x.data.lamp as THREE.Light).intensity = 0;
    if (x.data.lampG) (x.data.lampG as THREE.Object3D).visible = false;
    const x0 = sheet.position.x, y0 = sheet.position.y, z0 = sheet.position.z, gx = edge.x + ux * 0.35, gz = edge.z + uz * 0.35, gy = st.ground(gx, gz) + 0.25;
    await c.tween(0.6, (u) => { sheet.position.set(x0 + (gx - x0) * u, y0 + (gy - y0) * u * u, z0 + (gz - z0) * u); sheet.rotation.z = u * 0.5; }, 'in');
    c.sfx('impact', 0.8, 0.8); c.cam.shake(0.5, 0.8);
    // the growth gives way where things press on it (the flora's own push field, held each frame of the scene; it
    // stands again after): the sheet's blow, his body, the drone's downwash, the ground by the hatch and the grave
    const F = G.world?.flora as { push?: (x: number, z: number, r: number, s: number) => void; impulse?: (x: number, z: number, r: number, s: number) => void } | undefined;
    const press: { at: () => { x: number; z: number }; r: number; s: number }[] = [];
    c.task(() => { for (const q of press) { const p = q.at(); try { F?.push?.(p.x, p.z, q.r, q.s); } catch { /* no flora */ } } });
    try { F?.impulse?.(fx, fz, 2.4, 1.4); } catch { /* no flora */ }
    press.push({ at: () => T, r: 1.8, s: 1 });
    rain.set(0.4);
    await c.wait(1.4);
    // close on him: the sheet against the wall beside him, the rain on them
    const L4 = st.at(fx, fz, 0.4);
    c.cam.move({ pos: view(L4, a + Math.PI - 0.55, 4.6, 1.9), look: L4, fov: 40, dur: 1.6, ease: 'inOut' });
    st.keep({ pos: view(L4, a + Math.PI - 0.55, 7, 2), look: L4, fov: 46 });
    const respond = c.say('TEO. RESPOND.', { who: 'UNIT 07', style: 'plain' });
    await c.wait(1); beat('strike');
    await respond;
    // 4. the forced carry: the carrier drone lifts him and brings him to the pod (always arrives; holding speeds it)
    const drone = new THREE.Group(); scene.add(drone); st.props.push(drone);
    void import('../colony/models').then(async (mm) => { const d = await mm.lowpixModel?.('drone_carrier', { height: 0.9, origin: 'ground' }); if (d) drone.add(d); }).catch(() => { /* drone stays empty */ });
    const hatch = spot(st, P, a, 3.2, 0), start = new V3(T.x, PEN.y, T.z);
    drone.position.set(start.x, start.y + 6, start.z);
    // the drone's lamp: his own light, clipped under the frame and turned down on him
    const lampG = x.data.lampG as THREE.Group | undefined, lamp = x.data.lamp as THREE.SpotLight | undefined;
    if (lampG && lamp) { drone.add(lampG); lampG.visible = true; lampG.position.set(0, -0.1, 0); lampG.rotation.set(0, 0, -Math.PI / 2); lamp.intensity = 10; lamp.distance = 10; lamp.angle = 0.7; }
    press.push({ at: () => drone.position, r: 2.6, s: 0.9 });
    await c.tween(1.6, (u) => { drone.position.y = start.y + 6 - 4.2 * u; }, 'out');
    T.carried = true;
    const prompt = carryPrompt(); c.onEnd(() => prompt.dispose());
    let k = 0;
    const HU = hatch.clone().setY(hatch.y + 2), cv = view(HU, a + Math.PI / 2 + 0.6, 6.8, 2.8), vox = cv.x - hatch.x, voz = cv.z - hatch.z, voy = cv.y - hatch.y - 3.0;
    // side-on and a little under the drone: the drone and the body it carries stand against the sky, over the scrub
    c.cam.track(() => ({ pos: new V3(drone.position.x + vox, drone.position.y + voy, drone.position.z + voz), look: drone.position.clone().setY(drone.position.y - 0.8) }), 2.5);
    c.task((dt) => {
      if (k >= 1) return true;
      const k0 = k; k = Math.min(1, k + dt * (prompt.held ? 0.16 : 0.07)); prompt.set(k);
      if (k0 < 0.5 && k >= 0.5) beat('carry');
      const px = start.x + (hatch.x - start.x) * k, pz = start.z + (hatch.z - start.z) * k, gy = st.ground(px, pz);
      // up off the ground, carried clear of the scrub, set down at the hatch
      const lift = Math.min(1, k / 0.12, (1 - k) / 0.12), up = lift * lift * (3 - 2 * lift);
      drone.position.set(px, gy + 1.8 + up * 1.4 + Math.sin(k * Math.PI) * 0.5, pz);
      T.set(px, drone.position.y - 1.45, pz);
      return false;
    });
    await c.until(() => k >= 1, 30);
    prompt.dispose();
    c.cam.track(null);
    T.carried = false; T.set(hatch.x, st.ground(hatch.x, hatch.z), hatch.z);
    await c.tween(1.2, (u) => { drone.position.y += 2.5 * u * 0.05; });
    // 5. at the pod: his last three lines
    // the drone hangs over him: its downwash lays the growth flat around him
    press.push({ at: () => hatch, r: 2.8, s: 1 });
    const L5 = hatch.clone().setY(hatch.y + 0.3);
    c.cam.cut(view(L5, a + 1.3, 3.2, 1.9), L5, 34);
    c.cam.move({ pos: view(L5, a + 1.15, 2.6, 1.6), look: hatch.clone().setY(hatch.y + 0.25), fov: 30, dur: 12, ease: 'inOut' });
    rain.set(0.3);
    await c.wait(1.2);
    await c.say(`Seven... the filter. It cracked when we came down. Six years ago.`, { who: 'TEO', style: 'plain', pitch: 0.74, hold: 1 });
    await c.say(`Keep them fed. They'll work for you if you keep them fed.`, { who: 'TEO', style: 'plain', pitch: 0.72, hold: 1.2 });
    const last = c.say(`You were always going to be fine.`, { who: 'TEO', style: 'plain', pitch: 0.7, hold: 1.6 });
    await c.wait(1); beat('lines');
    await last;
    await c.wait(1.2);
    // 6. blackout; rain; the grave
    await c.fade(1, 0.6);
    rain.set(0);
    await c.wait(2.0);
    rain.set(0.7);
    const gv = x.data.grave as { x: number; z: number };
    const grave = placeGrave(g, gv); x.data.graveObj = grave;
    const GV = st.at(gv.x, gv.z);
    press.length = 0; press.push({ at: () => gv, r: 2.4, s: 1 });
    const L6 = GV.clone().setY(GV.y + 0.6);
    c.cam.cut(view(L6, a + 2.8, 5.5, 1.6), L6, 40);
    await c.fade(0, 2.2);
    c.cam.move({ pos: view(L6, a + 2.6, 4, 1.1), look: GV.clone().setY(GV.y + 0.5), dur: 8, ease: 'inOut' });
    await c.wait(2.5);
    st.keep();
    beat('grave');
    await c.card('TEO BARRERA', 'SURVEY LEAD · UNAA PATHFINDER', 'HE TAUGHT US', 4.2, 'IN MEMORIAM');
    rain.set(0.2);
    await c.wait(0.6);
  },
  brief: () => `Teo Barrera is buried by the pens. The colony is yours now.`,
  options: () => [],
};

/** the death itself, through the social layer (Teo) and the colony (anyone it still keeps on the ground) */
export function killTeammates(g: unknown, ids: string[]) {
  const G = anyG(g as never);
  if (ids.includes(GUIDE_ID) && G.guide) { try { G.guide.model.rig.root.visible = false; G.guide.dead = true; } catch (e) { console.error('teo', e); } }
  for (const tm of (G.colony?.teammates ?? []) as any[]) {
    if (!tm || tm.alive === false) continue;
    try { if (typeof tm.kill === 'function') tm.kill('lightning'); else { tm.alive = false; tm.dead = true; } } catch (e) { console.error('teammate', e); }
  }
  G.emit?.('teammates-dead', { ids, how: 'lightning' });
}
