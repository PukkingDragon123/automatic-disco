// ICONS v8 · THE TOOL TURRET in the studio look (it stands beside the dock's props): the current tool large and alone
// on a turret head over a geared pedestal, every part a detailed PBR piece: a bolted hex foot, an anodised pedestal
// with panel seams and a brass collar, a teal light strip, a recessed gear train (three bevelled gears on brass hubs,
// screws), four slot LEDs and a power lamp in chrome bezels, an orange hydraulic piston with a chrome rod, a cable run
// with ferrules up the back, a machined column, a head with four clamp jaws, a status lens on a stalk.
// Same named parts and state as the kit's mTurret (head, tool, gearA..C, rod, led0..3, ledP, strip, lens;
// userData.state: TurretState), so the tool widget drives it unchanged; animTurret8 lights the LEDs on PBR materials.
import * as THREE from 'three';
import { M, mat } from './mats';
import { PI, TAU, put, mesh, grp, rbox, bcyl, cyl, sph, tor, extrude, roundPoly, gear, screw, bolt, seam, cable, decal, textDecal, hazardTex } from './kit';
import { mountTool, type TurretState } from '../kit/hardware';

type Build = () => THREE.Object3D | Promise<THREE.Object3D | null>;
/** an LED with its own emissive material (each pulses on its own) in a chrome bezel; the lit sphere is named */
function led8(p: THREE.Object3D, pos: [number, number, number], col: number, name: string, r = 0.03, rot: [number, number, number] = [0, 0, 0]) {
  const g = grp(p, pos, rot);
  put(g, mesh(tor(r * 1.05, r * 0.3, 8, 24), M.chrome()), [0, 0, r * 0.2]);
  put(g, mesh(cyl(r * 1.2, r * 1.2, r * 0.5, 16), M.dark()), [0, 0, -r * 0.1], [PI / 2, 0, 0]);
  const m = new THREE.MeshStandardMaterial({ color: col, emissive: new THREE.Color(col), emissiveIntensity: 2, roughness: 0.25 });
  const l = put(g, mesh(sph(r, 16, 12), m), [0, 0, r * 0.15]); l.scale.z = 0.75; l.name = name; l.userData.col = col;
  return l;
}
export function mTurret8(tool: Build | null): THREE.Group {
  const g = new THREE.Group();
  // a flat side faces the viewer (+z after the extrusion is laid down), so the front gear panel sits flush on it
  const hex = (r: number) => { const pts: [number, number][] = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return pts; };
  // the foot and the pedestal
  put(g, mesh(extrude(roundPoly(hex(0.76), 0.04), 0.1, 0.025, 3), M.dark()), [0, 0.05, 0], [-PI / 2, 0, 0]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; bolt(g, [Math.cos(a) * 0.68, 0.1, Math.sin(a) * 0.68], 0.03, [-PI / 2, 0, 0]); }
  put(g, mesh(extrude(roundPoly(hex(0.66), 0.05), 0.22, 0.03, 3), M.anod('grey', 1.2)), [0, 0.215, 0], [-PI / 2, 0, 0]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + PI / 6; seam(g, [Math.cos(a) * 0.577, 0.215, Math.sin(a) * 0.577], 0.2, [0, -a, PI / 2], 0.008); }
  decal(g, hazardTex(), 0.46, 0.05, [-0.02, 0.105, 0.58], [0, 0, 0]);
  put(g, mesh(bcyl(0.5, 0.56, 0.06, 0.015, 48), M.brass()), [0, 0.355, 0]);
  const stripM = new THREE.MeshStandardMaterial({ color: 0x40e0c8, emissive: new THREE.Color(0x40e0c8), emissiveIntensity: 1.5, roughness: 0.3 });
  const strip = put(g, mesh(tor(0.535, 0.02, 8, 64), stripM), [0, 0.33, 0], [PI / 2, 0, 0]); strip.name = 'strip'; strip.userData.col = 0x40e0c8;
  // the recessed gear train on the front face
  const train = grp(g, [0, 0.2, 0.575]);
  put(train, mesh(rbox(0.82, 0.26, 0.04, 0.02), M.ink()), [0, 0, -0.015]);
  put(train, mesh(rbox(0.86, 0.3, 0.02, 0.01), M.machined()), [0, 0, -0.03]);
  const gA = put(train, mesh(gear(0.12, 14, 0.04, { spokes: 4 }), M.steel()), [-0.2, 0.0, 0.02]); gA.name = 'gearA';
  const gB = put(train, mesh(gear(0.075, 9, 0.04, { spokes: 0 }), M.brass()), [-0.02, 0.04, 0.02]); gB.name = 'gearB';
  const gC = put(train, mesh(gear(0.095, 11, 0.04, { spokes: 0 }), M.steel()), [0.17, -0.01, 0.02]); gC.name = 'gearC';
  for (const m of [gA, gB, gC]) put(m, mesh(bcyl(0.024, 0.024, 0.06, 0.006, 12), M.brass()), [0, 0, 0.02], [PI / 2, 0, 0]);
  for (const [x, y] of [[-0.38, 0.1], [0.38, 0.1], [-0.38, -0.1], [0.38, -0.1]]) screw(train, [x, y, 0.0], 0.018, [0, 0, 0], true);
  // slot LEDs (one per quick slot) and the power lamp
  for (let i = 0; i < 4; i++) led8(g, [-0.45 + i * 0.075, 0.3, 0.5], 0x50ff60, 'led' + i, 0.024, [-0.5, 0, 0]);
  led8(g, [0.44, 0.3, 0.5], 0xffa020, 'ledP', 0.032, [-0.5, 0, 0]);
  decal(g, textDecal('tur', 'UNAA-07 TOOL MOUNT', { w: 512, h: 48, fg: '#d8d0b8', size: 0.6 }), 0.42, 0.04, [0.02, 0.06, 0.6], [0, 0, 0], { metal: 0.3 });
  // the piston on the right flank, a cable run up the back
  const pis = grp(g, [0.64, 0.17, 0.12], [0, 0, -0.12]);
  put(pis, mesh(bcyl(0.05, 0.05, 0.26, 0.01, 20), M.paint(0xe06a24)), [0, 0.13, 0]);
  put(pis, mesh(bcyl(0.062, 0.062, 0.03, 0.008, 20), M.dark()), [0, 0.27, 0]);
  put(pis, mesh(bcyl(0.062, 0.062, 0.03, 0.008, 20), M.dark()), [0, 0.0, 0]);
  const rod = put(pis, mesh(bcyl(0.022, 0.022, 0.3, 0.005, 12), M.chrome()), [0, 0.3, 0]); rod.name = 'rod';
  cable(g, [[-0.5, 0.2, -0.45], [-0.56, 0.42, -0.35], [-0.32, 0.56, -0.18], [-0.12, 0.52, -0.08]], 0.025, M.rubber(), M.brass());
  cable(g, [[0.4, 0.3, -0.42], [0.46, 0.5, -0.3], [0.2, 0.56, -0.14]], 0.018, mat({ color: 0xc8301e, rough: 0.6 }), M.brass());
  // the column and the head: a hub, four clamp jaws round the tool's mount, a status lens on a stalk
  put(g, mesh(bcyl(0.13, 0.16, 0.22, 0.02, 32), M.machined()), [0, 0.46, 0]);
  const head = grp(g, [0, 0.58, 0]); head.name = 'head';
  put(head, mesh(extrude(roundPoly(hex(0.33).map(([x, y]) => [x, y] as [number, number]), 0.04), 0.12, 0.025, 3), M.anod('grey')), [0, 0, 0], [-PI / 2, 0, 0]);
  put(head, mesh(bcyl(0.22, 0.26, 0.05, 0.012, 32), M.dark()), [0, 0.085, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; const j = grp(head, [Math.cos(a) * 0.27, 0.1, Math.sin(a) * 0.27], [0, -a, 0]); put(j, mesh(rbox(0.08, 0.14, 0.12, 0.02), M.paint(0xe06a24))); screw(j, [0.041, 0.03, 0], 0.012, [0, PI / 2, 0]); }
  const stalk = grp(head, [-0.3, 0.05, -0.12]);
  put(stalk, mesh(bcyl(0.015, 0.015, 0.26, 0.004, 8), M.steel()), [0, 0.13, 0]);
  const lensM = new THREE.MeshStandardMaterial({ color: 0xffb040, emissive: new THREE.Color(0xffb040), emissiveIntensity: 1.5, roughness: 0.1 });
  const lens = put(stalk, mesh(sph(0.045, 20, 14), lensM), [0, 0.28, 0]); lens.name = 'lens'; lens.userData.col = 0xffb040;
  put(stalk, mesh(tor(0.046, 0.01, 6, 20), M.chrome()), [0, 0.28, 0], [PI / 2, 0, 0]);
  const hold = grp(head, [0, 0.62, 0]); hold.name = 'tool';
  mountTool(hold, tool, 1.45);
  g.userData.state = { slot: 0, locked: false, live: false, flash: 0, rise: 1, ang: 0, goal: 0, leds: [true, true, true, true] } as TurretState;
  return g;
}
const ease = (cur: number, goal: number, dt: number, k = 8) => cur + (goal - cur) * Math.min(1, dt * k);
/** the turret's living parts (head swing, tool rising in, gear train, piston, LEDs) on PBR materials */
export function animTurret8(root: THREE.Object3D, t: number) {
  const base = root.userData.state ? root : root.children[0] ?? root, st = base.userData.state as TurretState | undefined; if (!st) return;
  const last = (base.userData.lt as number) ?? t, dt = Math.min(0.1, Math.max(0, t - last)); base.userData.lt = t;
  const head = base.getObjectByName('head'), hold = base.getObjectByName('tool'); if (!head) return;
  const a0 = st.ang; st.ang += (st.goal - st.ang) * Math.min(1, dt * 6); const da = st.ang - a0;
  head.rotation.y = st.ang;
  st.rise = Math.min(1, st.rise + dt * 2.4);
  if (hold) { const k = st.rise, e = 1 - (1 - k) * (1 - k); hold.position.y = 0.62 - (1 - e) * 0.55 + Math.sin(k * PI) * 0.06; hold.scale.setScalar(0.35 + 0.65 * e); hold.rotation.y = -st.ang + (1 - e) * 1.2; }
  hold?.traverse((o) => { const up = o.userData?.update as ((dt: number, t: number) => void) | undefined; if (typeof up === 'function') { try { up(dt, t); } catch { /* its own */ } } });
  base.userData.gear = ((base.userData.gear as number) ?? 0) + da * 3 + dt * 0.25;
  const gr = base.userData.gear as number, gA = base.getObjectByName('gearA'), gB = base.getObjectByName('gearB'), gC = base.getObjectByName('gearC'), rod = base.getObjectByName('rod');
  if (gA) gA.rotation.z = gr; if (gB) gB.rotation.z = -gr * (14 / 9) + 0.2; if (gC) gC.rotation.z = -gr * (14 / 11);
  base.userData.pump = ease((base.userData.pump as number) ?? 0, Math.min(1, Math.abs(st.goal - st.ang) * 1.5), dt, 6);
  if (rod) rod.position.y = 0.3 + (base.userData.pump as number) * 0.14;
  const leds: Record<string, 'on' | 'off' | 'pulse' | 'blink'> = {};
  for (let i = 0; i < 4; i++) leds['led' + i] = !st.leds[i] ? 'off' : i === st.slot ? (st.live ? 'blink' : 'on') : 'pulse';
  leds.ledP = Math.abs(st.goal - st.ang) > 0.02 || st.rise < 1 ? 'blink' : 'on';
  leds.strip = st.live ? 'on' : 'pulse';
  leds.lens = st.live ? 'blink' : st.locked ? 'off' : st.flash > performance.now() / 1000 ? 'on' : 'pulse';
  for (const [name, s] of Object.entries(leds)) {
    const m = base.getObjectByName(name) as THREE.Mesh | undefined; const mm = m?.material as THREE.MeshStandardMaterial | undefined; if (!mm?.isMeshStandardMaterial) continue;
    const k = s === 'off' ? 0.02 : s === 'on' ? 1 : s === 'blink' ? (Math.floor(t * 3) % 2 ? 1.2 : 0.06) : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 4));
    mm.emissiveIntensity = k * 2.6; mm.color.setHex(s === 'off' ? 0x30343a : (m!.userData.col as number));
  }
}
