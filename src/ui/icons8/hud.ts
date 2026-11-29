// ICONS v8 · HUD MODELS: the corner (sol dial, time keys, power cell, oxygen bottle), the shared buttons and badges
// (close, padlock, compass, globe, credits, gift, bunk, knowledge kinds, wrench, crew, hab, drone). Each is a small
// manufactured object: bevelled parts, screws, seams, decals, lamps, library materials.
import * as THREE from 'three';
import { M, mat } from './mats';
import { PI, TAU, put, mesh, grp, rbox, bcyl, cyl, sph, tor, cone, lathe, extrude, roundPoly, roundRect, tube, gear, screw, bolt, rivet, rivetRow, seam, led, knurl, cable, canvasTex, decal, wrapDecal, textDecal, hazardTex, fbm, fbm3, type V3 } from './kit';

const pose = (g: THREE.Group, yaw: number, pitch: number, extra: Record<string, number> = {}) => { g.userData.iconPose = { yaw, pitch, ...extra }; return g; };
export const LEVEL: Record<string, number> = { ok: 0x58e04a, warn: 0xffaa22, crit: 0xff3a24 };

// ------------------------------------------------------------------ the sol dial
const skyTex = () => canvasTex('sky8', 256, 256, (c, w, h) => {
  // the disc's upper half is day, the lower half night, dusk and dawn between (the disc turns with the hour)
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#3a9ef0'); g.addColorStop(0.36, '#7ccaf4'); g.addColorStop(0.46, '#f8c890'); g.addColorStop(0.5, '#f07a48');
  g.addColorStop(0.54, '#6a3a8a'); g.addColorStop(0.64, '#24367a'); g.addColorStop(1, '#141c4a');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { const x = fbm(i * 1.7, 3.1, 1, 9) * w * 1.6 % w, y = h * 0.6 + fbm(2.3, i * 1.3, 1, 4) * h * 0.4 * 1.7 % (h * 0.4); const r = (i % 7 === 0 ? 2.2 : 1.1); c.fillStyle = i % 5 ? '#e8eeff' : '#ffe6b0'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  // high thin clouds on the day half
  c.globalAlpha = 0.35; c.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(30 + i * 40, 40 + (i % 3) * 18, 26, 5, 0, 0, TAU); c.fill(); }
  c.globalAlpha = 1;
});
const moonTex = () => canvasTex('moon8', 128, 64, (c, w, h) => { const img = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fbm(x / 10, y / 10, 4, 3), k = 170 + v * 80 - (fbm(x / 5, y / 5, 2, 7) > 0.68 ? 60 : 0); const i = (y * w + x) * 4; img.data[i] = k; img.data[i + 1] = k; img.data[i + 2] = k * 1.05; img.data[i + 3] = 255; } c.putImageData(img, 0, 0); });
export function mDial(day: number): THREE.Group {
  const g = new THREE.Group(), a = (day % 1) * TAU;
  // the housing and bezel (the dial faces +Z)
  put(g, mesh(bcyl(1.0, 1.04, 0.22, 0.05, 64), M.gun(1.5)), [0, 0, -0.1], [PI / 2, 0, 0]);
  put(g, mesh(lathe([[0.84, 0.0], [0.86, 0.06], [0.95, 0.1], [1.02, 0.07], [1.04, 0.0], [1.02, -0.05]], 72), M.brass(2)), [0, 0, 0.03], [PI / 2, 0, 0]);
  for (let i = 0; i < 60; i++) { const t = (i / 60) * TAU; put(g, mesh(rbox(0.018, 0.05, 0.08, 0.006, 1), M.brassD()), [Math.cos(t) * 1.035, Math.sin(t) * 1.035, 0.01], [0, 0, t]); }
  // hour ticks engraved in the bezel
  for (let i = 0; i < 12; i++) { const t = (i / 12) * TAU; put(g, mesh(rbox(0.012, i % 3 ? 0.04 : 0.07, 0.02, 0.004, 1), M.ink()), [Math.cos(t) * 0.915, Math.sin(t) * 0.915, 0.115], [0, 0, t + PI / 2]); }
  // the sky disc, turned by the time of day, with the sun and the moon riding it
  const face = grp(g, [0, 0, 0.035]); face.rotation.z = -a;
  put(face, mesh(new THREE.CircleGeometry(0.84, 64), new THREE.MeshStandardMaterial({ map: skyTex(), roughness: 0.6, metalness: 0, emissive: new THREE.Color(0xffffff), emissiveMap: skyTex(), emissiveIntensity: 0.55 })), [0, 0, 0.005]);
  const sun = put(face, mesh(sph(0.15, 24, 16), M.lamp(0xffc040, 3.4)), [0, 0.56, 0.06]);
  put(face, mesh(tor(0.2, 0.012, 6, 32), M.lamp(0xffd070, 1.6)), [0, 0.56, 0.05]); void sun;
  const moon = put(face, mesh(sph(0.11, 20, 14), new THREE.MeshStandardMaterial({ map: moonTex(), roughness: 0.8, emissive: new THREE.Color(0x8890a8), emissiveIntensity: 0.4 })), [0, -0.56, 0.05]); moon.rotation.y = 0.6;
  // the landscape plate over the lower half: a dark ridge line with a brass trim
  const ridge: [number, number][] = [[-0.86, -0.02]];
  for (let i = 0; i <= 24; i++) { const x = -0.84 + (i / 24) * 1.68; ridge.push([x, 0.02 + Math.sin(x * 7.3) * 0.035 + Math.sin(x * 15.1 + 1) * 0.018 + (Math.abs(x + 0.3) < 0.12 ? 0.08 - Math.abs(x + 0.3) * 0.6 : 0)]); }
  ridge.push([0.86, -0.02]);
  for (let i = 0; i <= 20; i++) { const t = (i / 20) * PI; ridge.push([Math.cos(t) * 0.86, -Math.sin(t) * 0.86]); }
  const land = new THREE.Shape(ridge.map(([x, y]) => new THREE.Vector2(x, y)));
  put(g, mesh(extrude(land, 0.05, 0.012, 2, 24), mat({ color: 0x2a3a34, metal: 0.2, rough: 0.55, clear: 0.4 })), [0, -0.0, 0.1]);
  // far hills behind (bluer), a dome of the settlement on the ridge
  const far: [number, number][] = [[-0.86, -0.1]]; for (let i = 0; i <= 16; i++) { const x = -0.84 + (i / 16) * 1.68; far.push([x, 0.07 + Math.sin(x * 4.1 + 2) * 0.05]); } far.push([0.86, -0.1]);
  put(g, mesh(extrude(new THREE.Shape(far.map(([x, y]) => new THREE.Vector2(x, y))), 0.02, 0.006, 1, 24), mat({ color: 0x46607a, rough: 0.6 })), [0, 0, 0.07]);
  put(g, mesh(new THREE.SphereGeometry(0.06, 20, 10, 0, TAU, 0, PI / 2), M.hull()), [-0.3, 0.07, 0.14]);
  put(g, mesh(tube(ridge.slice(1, 26).map(([x, y]) => [x, y, 0.13] as V3), 0.012, 64, 6), M.brass()), [0, 0, 0]);
  // a little settlement lamp on the ridge
  put(g, mesh(sph(0.018, 10, 8), M.lamp(0xffb040, 4)), [-0.22, 0.06, 0.15]);
  // the index at the top and the glass
  put(g, mesh(extrude(roundPoly([[-0.07, 0.1], [0.07, 0.1], [0, -0.06]], 0.015), 0.05, 0.012), M.enamel(0xd0301c)), [0, 0.9, 0.16]);
  const dome = mesh(new THREE.SphereGeometry(1.6, 48, 12, 0, TAU, 0, 0.56), M.glass(0xd8ecff, 0.1)); put(g, dome, [0, 0, -1.33], [PI / 2, 0, 0]);
  for (const t of [PI / 4, 3 * PI / 4, 5 * PI / 4, 7 * PI / 4]) screw(g, [Math.cos(t) * 0.965, Math.sin(t) * 0.965, 0.1], 0.03, [0, 0, 0], false);
  return pose(g, 0.16, 0.16, { fill: 0.9 });
}

// ------------------------------------------------------------------ time keys
const glyphs = (kind: string): THREE.Shape[] => {
  if (kind === 'pause') return [roundPoly([[-0.34, -0.44], [-0.08, -0.44], [-0.08, 0.44], [-0.34, 0.44]], 0.07), roundPoly([[0.08, -0.44], [0.34, -0.44], [0.34, 0.44], [0.08, 0.44]], 0.07)];
  const n = Number(kind.slice(1)) || 1, w = n === 1 ? 0.72 : n === 2 ? 0.5 : 0.4, step = n === 1 ? 0 : n === 2 ? 0.42 : 0.34;
  return Array.from({ length: n }, (_, i) => { const x = (i - (n - 1) / 2) * step; return roundPoly([[x - w / 2, -0.44], [x + w / 2, 0], [x - w / 2, 0.44]], 0.07); });
};
export function mTimeKey(kind: string, on: boolean): THREE.Group {
  const g = new THREE.Group();
  const face = on ? mat({ color: 0xffa838, metal: 0.05, rough: 0.3, clear: 0.9, emissive: 0xff7a10, emissiveK: 0.7 }) : mat({ color: 0xece2c8, metal: 0.05, rough: 0.34, clear: 0.9, clearRough: 0.12 });
  const back = on ? M.brass(1) : M.gun(1);
  for (const s of glyphs(kind)) {
    put(g, mesh(extrude(s, 0.2, 0.06, 4, 16), face), [0, 0, 0.06]);
    const b = put(g, mesh(extrude(s, 0.12, 0.05, 3, 16), back), [0, 0, -0.06]); b.scale.set(1.14, 1.1, 1);
  }
  // a tiny lamp under the live speed
  if (on) put(g, mesh(rbox(0.6, 0.06, 0.06, 0.02), M.lamp(0xffb040, 3)), [0, -0.6, 0]);
  return pose(g, 0.32, 0.22, { fill: 0.86 });
}

// ------------------------------------------------------------------ the power cell
const cellLabel = () => canvasTex('cell8', 512, 192, (c, w, h) => {
  c.fillStyle = '#23272c'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#f0b428'; c.fillRect(0, 18, w, 12); c.fillRect(0, h - 30, w, 12);
  c.fillStyle = '#e8e2d2'; c.font = '900 44px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('UNAA', w * 0.18, h * 0.52); c.fillText('120 kWh', w * 0.82, h * 0.52);
  c.font = '700 20px Arial, sans-serif'; c.fillStyle = '#9aa2a8'; c.fillText('Li-S  CELL  07', w * 0.18, h * 0.72); c.fillText('DO NOT PUNCTURE', w * 0.82, h * 0.72);
});
export function mBattery(cells: number, level: string, blink: boolean): THREE.Group {
  const g = new THREE.Group(), R = 0.38, H = 1.22;
  put(g, mesh(bcyl(R, R, H, 0.04, 48), M.anod('grey', 1)), [0, H / 2, 0]);
  wrapDecal(g, cellLabel(), R + 0.002, H * 0.62, PI * 1.25, [0, H * 0.5, 0], { rough: 0.5 }).rotation.y = PI + PI;
  // end caps, ribs, the terminal
  for (const y of [0.05, H - 0.05]) put(g, mesh(bcyl(R + 0.025, R + 0.025, 0.12, 0.03, 48), M.machined()), [0, y, 0]);
  put(g, mesh(bcyl(0.16, 0.18, 0.1, 0.02, 32), M.gun()), [0, H + 0.04, 0]);
  put(g, mesh(bcyl(0.09, 0.09, 0.1, 0.02, 24), M.brass()), [0, H + 0.12, 0]);
  put(g, mesh(tor(0.1, 0.018, 8, 24), M.enamel(0xd0301c)), [0, H + 0.09, 0], [PI / 2, 0, 0]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; put(g, mesh(cyl(0.012, 0.012, 0.03, 8), M.ink()), [Math.cos(a) * 0.32, H + 0.0, Math.sin(a) * 0.32]); }
  // the level window: a sunk frame, glass, five cells
  const win = grp(g, [0, 0.6, R - 0.02]);
  put(win, mesh(rbox(0.34, 0.86, 0.08, 0.04), M.machined()), [0, 0, 0.02]);
  put(win, mesh(rbox(0.26, 0.78, 0.06, 0.02), M.hole()), [0, 0, 0.04]);
  const col = LEVEL[level] ?? LEVEL.ok;
  for (let i = 0; i < 5; i++) { const lit = i < cells && !(blink && i === cells - 1); put(win, mesh(rbox(0.2, 0.12, 0.05, 0.015), lit ? M.lamp(col, 2.6) : M.matte(0x22282a, 0.4, 0.3)), [0, -0.3 + i * 0.15, 0.06]); }
  put(win, mesh(rbox(0.26, 0.78, 0.02, 0.01), M.glass(0xd0f0ff, 0.18)), [0, 0, 0.1]);
  for (const [x, y] of [[-0.12, 0.38], [0.12, 0.38], [-0.12, -0.38], [0.12, -0.38]]) screw(win, [x, y, 0.06], 0.018);
  return pose(g, 0.38, 0.24, { fill: 0.86 });
}

// ------------------------------------------------------------------ the oxygen bottle
const o2Label = () => canvasTex('o2l8', 512, 128, (c, w, h) => {
  c.fillStyle = '#f2efe6'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a4a7a'; c.fillRect(0, h - 16, w, 8);
  c.fillStyle = '#123'; c.font = '900 80px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('O', w / 2 - 14, h * 0.5);
  c.font = '900 40px "Arial Black", Arial, sans-serif'; c.fillText('2', w / 2 + 30, h * 0.66);
  c.font = '700 18px Arial'; c.fillStyle = '#556'; c.fillText('MED  OXYGEN', w * 0.2, h * 0.5); c.fillText('200 BAR', w * 0.8, h * 0.5);
});
const gaugeFace = () => canvasTex('gface8', 128, 128, (c, w) => {
  c.fillStyle = '#f4f0e4'; c.beginPath(); c.arc(w / 2, w / 2, w / 2, 0, TAU); c.fill();
  c.strokeStyle = '#d02a1a'; c.lineWidth = 10; c.beginPath(); c.arc(w / 2, w / 2, w * 0.38, PI * 0.75, PI * 1.0); c.stroke();
  c.strokeStyle = '#30a040'; c.beginPath(); c.arc(w / 2, w / 2, w * 0.38, PI * 1.6, PI * 2.25); c.stroke();
  c.strokeStyle = '#111'; c.lineWidth = 3; for (let i = 0; i <= 10; i++) { const t = PI * 0.75 + (i / 10) * PI * 1.5; c.beginPath(); c.moveTo(w / 2 + Math.cos(t) * w * 0.3, w / 2 + Math.sin(t) * w * 0.3); c.lineTo(w / 2 + Math.cos(t) * w * 0.44, w / 2 + Math.sin(t) * w * 0.44); c.stroke(); }
});
export function mO2(q: number, level: string): THREE.Group {
  const g = new THREE.Group(), crit = level === 'crit';
  const body = M.paint(crit ? 0xc8321e : 0x2f7cc8, 1.5);
  put(g, mesh(lathe([[0, 0], [0.3, 0], [0.34, 0.03], [0.36, 0.1], [0.36, 0.86], [0.33, 0.98], [0.24, 1.08], [0.13, 1.13], [0.1, 1.15], [0, 1.15]], 56), body));
  put(g, mesh(bcyl(0.37, 0.37, 0.08, 0.02, 48), M.rubber()), [0, 0.04, 0]);
  wrapDecal(g, o2Label(), 0.362, 0.26, PI * 1.3, [0, 0.74, 0], { rough: 0.4 });
  // the sight glass at the front: the oxygen left
  const sg = grp(g, [0, 0.36, 0.35]);
  put(sg, mesh(rbox(0.13, 0.5, 0.05, 0.03), M.machined()), [0, 0, 0]);
  put(sg, mesh(rbox(0.08, 0.44, 0.04, 0.02), M.hole()), [0, 0, 0.012]);
  const lv = Math.max(0.03, Math.min(1, q / 12)) * 0.42;
  put(sg, mesh(rbox(0.06, lv, 0.035, 0.012), M.lamp(crit ? 0xff4a30 : level === 'warn' ? 0xffaa22 : 0x58e0ff, 2.2)), [0, -0.21 + lv / 2, 0.018]);
  put(sg, mesh(rbox(0.08, 0.44, 0.015, 0.006), M.glass(0xe0f6ff, 0.2)), [0, 0, 0.035]);
  // the valve: a brass block, the hand wheel, the outlet, a pressure gauge
  put(g, mesh(bcyl(0.1, 0.11, 0.12, 0.02, 24), M.brass()), [0, 1.2, 0]);
  put(g, mesh(rbox(0.2, 0.18, 0.18, 0.03), M.brass()), [0, 1.33, 0]);
  put(g, mesh(cyl(0.025, 0.025, 0.14, 12), M.steel()), [0, 1.47, 0]);
  const wh = grp(g, [0, 1.55, 0]);
  put(wh, mesh(tor(0.13, 0.025, 10, 36), M.paint(0x2a2a2e)), [0, 0, 0], [PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) put(wh, mesh(rbox(0.26, 0.025, 0.025, 0.008, 1), M.paint(0x2a2a2e)), [0, 0, 0], [0, (i / 3) * PI, 0]);
  put(wh, mesh(bcyl(0.035, 0.035, 0.04, 0.008, 16), M.brass()), [0, 0.01, 0]);
  put(g, mesh(bcyl(0.045, 0.05, 0.14, 0.01, 16), M.brass()), [0.16, 1.32, 0], [0, 0, PI / 2]);
  knurl(g, [0.24, 1.32, 0], 0.055, 0.05, 18, M.brassD(), [0, 0, PI / 2]);
  const ga = grp(g, [0, 1.34, 0.12], [-0.15, 0, 0]);
  put(ga, mesh(bcyl(0.1, 0.1, 0.05, 0.012, 32), M.chrome()), [0, 0, 0], [PI / 2, 0, 0]);
  put(ga, mesh(new THREE.CircleGeometry(0.085, 32), new THREE.MeshStandardMaterial({ map: gaugeFace(), roughness: 0.4 })), [0, 0, 0.026]);
  put(ga, mesh(rbox(0.012, 0.075, 0.006, 0.003, 1), M.enamel(0x101010)), [0.02, 0.02, 0.03], [0, 0, crit ? 1.9 : level === 'warn' ? 0.7 : -0.6]);
  put(ga, mesh(sph(0.09, 24, 8), M.glass(0xffffff, 0.14)), [0, 0, 0.02], [0, 0, 0], [1, 1, 0.3]);
  return pose(g, 0.42, 0.26, { fill: 0.86 });
}

// ------------------------------------------------------------------ close
export function mClose(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(bcyl(0.62, 0.64, 0.16, 0.045, 64), M.gun(1.2)), [0, 0, -0.02], [PI / 2, 0, 0]);
  put(g, mesh(tor(0.6, 0.035, 10, 64), M.machined()), [0, 0, 0.06]);
  put(g, mesh(bcyl(0.5, 0.5, 0.04, 0.01, 64), M.dark()), [0, 0, 0.055], [PI / 2, 0, 0]);
  const bar = roundRect(0.84, 0.2, 0.07);
  for (const a of [PI / 4, -PI / 4]) put(g, mesh(extrude(bar, 0.1, 0.04, 4), M.enamel(0xd42a1a)), [0, 0, 0.13], [0, 0, a]);
  for (let i = 0; i < 4; i++) { const t = i * PI / 2; screw(g, [Math.cos(t) * 0.53, Math.sin(t) * 0.53, 0.07], 0.035, [0, 0, 0], true); }
  return pose(g, 0.28, 0.22, { fill: 0.86 });
}

// ------------------------------------------------------------------ padlock
export function mPadlock(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(rbox(0.86, 0.7, 0.36, 0.09, 4), M.brass(1.5)), [0, 0.35, 0]);
  put(g, mesh(rbox(0.9, 0.12, 0.4, 0.04), M.steel()), [0, 0.66, 0]);
  put(g, mesh(rbox(0.9, 0.08, 0.4, 0.03), M.steel()), [0, 0.06, 0]);
  const sh = grp(g, [0, 0.72, 0]);
  put(sh, mesh(tor(0.27, 0.07, 16, 40, PI), M.chrome()), [0, 0.22, 0]);
  for (const x of [-0.27, 0.27]) put(sh, mesh(cyl(0.07, 0.07, 0.24, 20), M.chrome()), [x, 0.11, 0]);
  // the keyhole and the maker's plate
  put(g, mesh(bcyl(0.09, 0.09, 0.04, 0.012, 32), M.steel()), [0, 0.4, 0.18], [PI / 2, 0, 0]);
  const kh = new THREE.Shape(); kh.absarc(0, 0.025, 0.035, 0, TAU, false);
  put(g, mesh(extrude(kh, 0.03, 0.004, 1), M.hole()), [0, 0.4, 0.2]);
  put(g, mesh(rbox(0.035, 0.08, 0.03, 0.01, 1), M.hole()), [0, 0.36, 0.2]);
  for (const x of [-0.3, 0.3]) rivet(g, [x, 0.22, 0.18], 0.03);
  decal(g, textDecal('lock', 'UNAA', { w: 128, h: 48, fg: '#5a3a10', size: 0.7 }), 0.3, 0.1, [0, 0.2, 0.182]);
  return pose(g, 0.34, 0.24, { fill: 0.84 });
}

// ------------------------------------------------------------------ compass (MAP)
const roseTex = () => canvasTex('rose8', 256, 256, (c, w) => {
  const m = w / 2; c.fillStyle = '#efe6cc'; c.beginPath(); c.arc(m, m, m, 0, TAU); c.fill();
  c.strokeStyle = '#2a2420'; for (let i = 0; i < 72; i++) { const t = (i / 72) * TAU, r0 = i % 6 ? m * 0.86 : m * 0.78; c.lineWidth = i % 6 ? 1.5 : 3; c.beginPath(); c.moveTo(m + Math.cos(t) * r0, m + Math.sin(t) * r0); c.lineTo(m + Math.cos(t) * m * 0.94, m + Math.sin(t) * m * 0.94); c.stroke(); }
  c.fillStyle = '#c8b48a'; for (let i = 0; i < 8; i++) { const t = (i / 8) * TAU - PI / 2, r = i % 2 ? m * 0.42 : m * 0.66; c.beginPath(); c.moveTo(m, m); c.lineTo(m + Math.cos(t - 0.16) * r * 0.32, m + Math.sin(t - 0.16) * r * 0.32); c.lineTo(m + Math.cos(t) * r, m + Math.sin(t) * r); c.closePath(); c.fill(); }
  c.font = '900 34px "Arial Black", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [t, s] of [[-PI / 2, 'N'], [0, 'E'], [PI / 2, 'S'], [PI, 'W']] as [number, string][]) { c.fillStyle = s === 'N' ? '#c0281a' : '#2a2420'; c.fillText(s, m + Math.cos(t) * m * 0.62, m + Math.sin(t) * m * 0.62 + 2); }
});
export function mCompass(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(lathe([[0, 0], [0.62, 0], [0.68, 0.04], [0.7, 0.12], [0.68, 0.2], [0.62, 0.22], [0.6, 0.18], [0, 0.18]], 72), M.brass(2)));
  for (let i = 0; i < 64; i++) { const t = (i / 64) * TAU; put(g, mesh(rbox(0.016, 0.1, 0.03, 0.005, 1), M.brassD()), [Math.cos(t) * 0.695, 0.11, Math.sin(t) * 0.695], [0, -t, 0]); }
  put(g, mesh(new THREE.CircleGeometry(0.6, 64), new THREE.MeshStandardMaterial({ map: roseTex(), roughness: 0.5 })), [0, 0.181, 0], [-PI / 2, 0, -PI / 2]);
  const n = grp(g, [0, 0.21, 0], [0, 0.45, 0]);
  const half = (len: number) => extrude(roundPoly([[-0.07, 0], [0, len], [0.07, 0]], 0.01), 0.03, 0.01, 2);
  put(n, mesh(half(0.48), M.enamel(0xd02a18)), [0, 0, 0], [-PI / 2, 0, 0]);
  put(n, mesh(half(0.48), M.steel()), [0, 0, 0], [-PI / 2, 0, PI]);
  put(n, mesh(bcyl(0.05, 0.05, 0.05, 0.015, 24), M.brass()), [0, 0.02, 0]);
  put(n, mesh(sph(0.025, 12, 8), M.lamp(0xff5030, 0.6)), [0, 0.05, 0]);
  put(g, mesh(new THREE.SphereGeometry(1.2, 48, 10, 0, TAU, 0, 0.53), M.glass(0xe8f4ff, 0.14)), [0, 0.22 - 1.03, 0]);
  // the bail and crown on top
  put(g, mesh(bcyl(0.08, 0.08, 0.12, 0.02, 24), M.brass()), [0, 0.12, -0.72], [PI / 2, 0, 0]);
  knurl(g, [0, 0.12, -0.8], 0.07, 0.06, 20, M.brassD(), [PI / 2, 0, 0]);
  put(g, mesh(tor(0.12, 0.025, 10, 32), M.brass()), [0, 0.12, -0.94], [PI / 2, 0, 0]);
  return pose(g, 0.35, 0.82, { fill: 0.86 });
}

// ------------------------------------------------------------------ globe (EMPIRE)
const planetTex = () => canvasTex('planet8', 512, 256, (c, w, h) => {
  const img = c.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h, lat = Math.abs(v - 0.5) * 2, th = v * PI;
    const px = Math.cos(u * TAU) * Math.sin(th) * 1.6, py = Math.cos(th) * 1.6, pz = Math.sin(u * TAU) * Math.sin(th) * 1.6;
    const e = fbm3(px + 7, py, pz, 6, 11) + (fbm3(px * 3, py * 3, pz * 3, 3, 4) - 0.5) * 0.18;
    let col: number[];
    if (lat > 0.86 + (fbm(u * 20, v * 9, 2, 2) - 0.5) * 0.1) col = [236, 242, 246];
    else if (e < 0.5) { const k = Math.max(0, (e - 0.3) / 0.2); col = [10 + k * 30, 46 + k * 70, 104 + k * 80]; }
    else if (e < 0.52) col = [214, 196, 132];
    else if (e < 0.64) { const k = (e - 0.52) / 0.12; col = lat > 0.6 ? [96, 118, 84] : lat < 0.25 && e < 0.58 ? [196, 160, 92] : [52 + k * 50, 120 - k * 16, 40]; }
    else if (e < 0.72) col = [128, 98, 64];
    else col = [176, 164, 150];
    const cl = fbm3(px * 2.2 + 3, py * 4, pz * 2.2, 4, 21); if (cl > 0.6) { const k = Math.min(1, (cl - 0.6) * 4) * 0.8; col = col.map((q) => q + (248 - q) * k); }
    const i = (y * w + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
});
export function mGlobe(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(lathe([[0, 0], [0.42, 0], [0.46, 0.03], [0.46, 0.08], [0.4, 0.12], [0.2, 0.15], [0.08, 0.2], [0, 0.2]], 64), M.woodD(1.5)));
  put(g, mesh(tor(0.44, 0.02, 8, 64), M.brass()), [0, 0.1, 0], [PI / 2, 0, 0]);
  put(g, mesh(bcyl(0.05, 0.07, 0.3, 0.015, 20), M.brass()), [0, 0.32, 0]);
  const axis = grp(g, [0, 0.98, 0], [0, 0, 0.41]);
  put(axis, mesh(sph(0.56, 64, 40), new THREE.MeshPhysicalMaterial({ map: planetTex(), roughness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.15 })), [0, 0, 0], [0, 0.9, 0]);
  const mer = grp(axis, [0, 0, 0], [0, PI / 2, -PI * 0.55]);
  put(mer, mesh(tor(0.62, 0.035, 12, 64, PI * 1.1), M.brass(2)));
  for (let i = 0; i <= 16; i++) { const t = (i / 16) * PI * 1.1; put(mer, mesh(rbox(0.05, 0.012, 0.075, 0.004, 1), M.brassD()), [Math.cos(t) * 0.655, Math.sin(t) * 0.655, 0], [0, 0, t]); }
  for (const s of [1, -1]) put(axis, mesh(bcyl(0.03, 0.03, 0.12, 0.01, 12), M.chrome()), [0, s * 0.6, 0]);
  put(g, mesh(tube([[0, 0.42, 0], [0.12, 0.42, 0], [0.42, 0.62, 0]], 0.025, 24, 8), M.brass()), [0, 0, 0], [0, PI, 0]);
  return pose(g, 0.25, 0.22, { fill: 0.86 });
}

// ------------------------------------------------------------------ credits, gift, bunk
export function mCoins(): THREE.Group {
  const g = new THREE.Group();
  const coin = (p: THREE.Object3D, pos: V3, rot: V3, face = false) => {
    const c = grp(p, pos, rot);
    put(c, mesh(bcyl(0.34, 0.34, 0.09, 0.02, 60), M.gold()));
    for (let i = 0; i < 40; i++) { const t = (i / 40) * TAU; put(c, mesh(rbox(0.012, 0.07, 0.016, 0.004, 1), M.gold()), [Math.cos(t) * 0.341, 0, Math.sin(t) * 0.341], [0, -t, 0]); }
    if (face) {
      put(c, mesh(tor(0.27, 0.018, 8, 48), M.gold()), [0, 0.046, 0], [PI / 2, 0, 0]);
      const st: [number, number][] = []; for (let i = 0; i < 10; i++) { const t = (i / 10) * TAU + PI / 2, r = i % 2 ? 0.08 : 0.19; st.push([Math.cos(t) * r, Math.sin(t) * r]); }
      put(c, mesh(extrude(roundPoly(st, 0.01), 0.03, 0.01, 2), M.gold()), [0, 0.05, 0], [-PI / 2, 0, 0]);
    }
    return c;
  };
  for (let i = 0; i < 5; i++) coin(g, [Math.sin(i * 2.3) * 0.025, 0.05 + i * 0.095, Math.cos(i * 1.7) * 0.025], [0, i * 0.7, 0], i === 4);
  coin(g, [0.6, 0.27, 0.12], [0.2, 0.4, 1.25], true);
  coin(g, [-0.42, 0.045, 0.34], [0, 1, 0], true);
  return pose(g, 0.4, 0.42, { fill: 0.86 });
}
export function mGift(): THREE.Group {
  const g = new THREE.Group(), paper = M.paint(0x2f8a6a, 1), rib = mat({ color: 0xc8241c, rough: 0.4, metal: 0.05, sheen: 0.25 });
  put(g, mesh(rbox(0.82, 0.58, 0.82, 0.03), paper), [0, 0.29, 0]);
  put(g, mesh(rbox(0.9, 0.16, 0.9, 0.035), paper), [0, 0.62, 0]);
  for (const r of [0, PI / 2]) { const b = grp(g, [0, 0, 0], [0, r, 0]); put(b, mesh(rbox(0.16, 0.74, 0.92, 0.02), rib), [0, 0.35, 0]); }
  for (const a of [0.55, -0.55]) put(g, mesh(tor(0.15, 0.05, 12, 32), rib), [Math.sin(a) * 0.15, 0.82, 0], [0.3, PI / 2, a], [1, 1, 0.6]);
  put(g, mesh(sph(0.07, 16, 12), rib), [0, 0.74, 0]);
  for (const s of [-1, 1]) put(g, mesh(rbox(0.06, 0.24, 0.02, 0.01), rib), [s * 0.08, 0.6, 0.46], [0, 0, s * 0.4]);
  decal(g, textDecal('gift', '07', { w: 96, h: 64, bg: '#f2ead8', fg: '#2a2420', size: 0.6 }), 0.18, 0.12, [-0.24, 0.3, 0.413], [0, 0, -0.1]);
  return pose(g, 0.6, 0.38, { fill: 0.84 });
}
export function mBunk(): THREE.Group {
  const g = new THREE.Group(), st = M.paint(0x6a7a68);
  for (const [x, z] of [[-0.6, -0.27], [0.6, -0.27], [-0.6, 0.27], [0.6, 0.27]]) put(g, mesh(bcyl(0.035, 0.035, 0.46, 0.01, 12), st), [x, 0.23, z]);
  for (const z of [-0.27, 0.27]) put(g, mesh(rbox(1.26, 0.06, 0.06, 0.02), st), [0, 0.38, z]);
  for (const x of [-0.6, 0.6]) { put(g, mesh(rbox(0.06, 0.06, 0.6, 0.02), st), [x, 0.38, 0]); put(g, mesh(rbox(0.05, 0.3, 0.56, 0.02), st), [x, 0.6, 0]); }
  put(g, mesh(rbox(1.18, 0.16, 0.52, 0.06, 4), M.fabric(0x8a9a6a)), [0, 0.47, 0]);
  put(g, mesh(rbox(0.66, 0.08, 0.56, 0.04, 3), M.fabric(0xb04a32)), [0.24, 0.57, 0]);
  put(g, mesh(rbox(0.12, 0.1, 0.56, 0.04, 3), M.fabric(0x8a3a28)), [-0.08, 0.6, 0]);
  put(g, mesh(rbox(0.3, 0.12, 0.42, 0.06, 4), M.fabric(0xf0ece0)), [-0.4, 0.6, 0], [0, 0, 0.1]);
  for (const x of [-0.6, 0.6]) for (const z of [-0.27, 0.27]) bolt(g, [x, 0.38, z + Math.sign(z) * 0.03], 0.018, [0, z > 0 ? 0 : PI, 0]);
  return pose(g, 0.62, 0.42, { fill: 0.86 });
}

// ------------------------------------------------------------------ knowledge kinds and small tools
export function mHelix(): THREE.Group {
  const g = new THREE.Group(), a = M.enamel(0x2fc490), b = M.enamel(0xd8508a);
  const N = 40, pa: V3[] = [], pb: V3[] = [];
  for (let i = 0; i <= N; i++) { const t = (i / N) * PI * 3.2, y = (i / N) * 1.3; pa.push([Math.cos(t) * 0.3, y, Math.sin(t) * 0.3]); pb.push([-Math.cos(t) * 0.3, y, -Math.sin(t) * 0.3]); }
  put(g, mesh(tube(pa, 0.05, 120, 10), a)); put(g, mesh(tube(pb, 0.05, 120, 10), b));
  for (let i = 2; i < N; i += 3) { const p = pa[i], q = pb[i], m = new THREE.Vector3((p[0] + q[0]) / 2, p[1], (p[2] + q[2]) / 2); const r = put(g, mesh(bcyl(0.022, 0.022, 0.58, 0.005, 10), i % 2 ? M.ceramic(0xf4e8c8) : M.ceramic(0x8ad0f0)), [m.x, m.y, m.z]); r.rotation.set(0, -Math.atan2(p[2], p[0]), PI / 2); }
  return pose(g, 0.3, 0.18, { fill: 0.84 });
}
export function mPick(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(bcyl(0.045, 0.05, 1.1, 0.01, 16), M.wood(0.5)), [0, 0.55, 0]);
  put(g, mesh(bcyl(0.06, 0.06, 0.3, 0.015, 16), M.leather()), [0, 0.2, 0]);
  for (let i = 0; i < 5; i++) put(g, mesh(tor(0.062, 0.008, 6, 20), M.leather()), [0, 0.08 + i * 0.06, 0], [PI / 2, 0, 0]);
  const head = new THREE.Shape(); head.moveTo(-0.6, 0.02); head.quadraticCurveTo(-0.3, 0.12, -0.06, 0.1); head.lineTo(0.06, 0.1); head.quadraticCurveTo(0.3, 0.12, 0.6, 0.0); head.quadraticCurveTo(0.3, 0.06, 0.06, 0.0); head.lineTo(-0.06, 0.0); head.quadraticCurveTo(-0.3, 0.04, -0.6, 0.02);
  put(g, mesh(extrude(head, 0.08, 0.02, 2), M.iron()), [0, 1.04, 0]);
  put(g, mesh(rbox(0.16, 0.16, 0.13, 0.03), M.iron()), [0, 1.09, 0]);
  put(g, mesh(rbox(0.05, 0.03, 0.135, 0.01), M.woodD()), [0, 1.18, 0]);
  g.rotation.z = 0.55;
  return pose(g, 0.25, 0.3, { fill: 0.86 });
}
export function mBolt(): THREE.Group {
  const g = new THREE.Group();
  const s = roundPoly([[0.12, 0.62], [-0.32, 0.0], [-0.02, 0.0], [-0.18, -0.62], [0.32, 0.12], [0.02, 0.12]], 0.03);
  put(g, mesh(extrude(s, 0.16, 0.05, 4), mat({ tex: 'enamel_cream', color: 0xffc030, rough: 0.3, clear: 0.9, emissive: 0xff9a10, emissiveK: 0.55 })), [0, 0, 0.04]);
  const b = put(g, mesh(extrude(s, 0.1, 0.04, 3), M.gun()), [0, 0, -0.06]); b.scale.set(1.12, 1.08, 1);
  return pose(g, 0.32, 0.2, { fill: 0.86 });
}
export function mDish(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(rbox(0.6, 0.12, 0.6, 0.03), M.gun()), [0, 0.06, 0]);
  for (const [x, z] of [[-0.23, -0.23], [0.23, -0.23], [-0.23, 0.23], [0.23, 0.23]]) bolt(g, [x, 0.12, z], 0.022, [-PI / 2, 0, 0]);
  put(g, mesh(bcyl(0.07, 0.09, 0.36, 0.015, 20), M.machined()), [0, 0.3, 0]);
  put(g, mesh(gear(0.17, 22, 0.04), M.brass()), [0, 0.18, 0], [PI / 2, 0, 0]);
  const yoke = grp(g, [0, 0.5, 0]);
  put(yoke, mesh(rbox(0.36, 0.06, 0.12, 0.02), M.gun()), [0, 0, 0]);
  for (const s of [-1, 1]) put(yoke, mesh(rbox(0.05, 0.2, 0.1, 0.02), M.gun()), [s * 0.17, 0.1, 0]);
  // the dish faces up and toward the viewer
  const head = grp(yoke, [0, 0.2, 0], [0.75, 0, 0]);
  put(head, mesh(bcyl(0.05, 0.05, 0.4, 0.01, 16), M.machined()), [0, 0, 0], [0, 0, PI / 2]);
  const R = 0.95, th = 0.52, rim = R * Math.sin(th), dep = R * (1 - Math.cos(th));
  put(head, mesh(new THREE.SphereGeometry(R, 64, 12, 0, TAU, PI - th, th), mat({ tex: 'panel_hull_white', color: 0xf6f2ea, rough: 0.38, metal: 0.1, side: THREE.DoubleSide, clear: 0.3 })), [0, R + 0.04, 0]);
  put(head, mesh(tor(rim, 0.022, 10, 64), M.machined()), [0, dep + 0.04, 0], [PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) { const t = (i / 3) * TAU + PI / 2; put(head, mesh(tube([[Math.cos(t) * rim * 0.96, dep + 0.05, Math.sin(t) * rim * 0.96], [Math.cos(t) * 0.16, 0.38, Math.sin(t) * 0.16], [0, 0.5, 0]], 0.012, 16, 6), M.machined())); }
  put(head, mesh(bcyl(0.05, 0.035, 0.12, 0.01, 16), M.gun()), [0, 0.52, 0]);
  led(head, [0, 0.58, 0], 0x50e0ff, 0.03, [-PI / 2, 0, 0]);
  cable(g, [[0.08, 0.22, 0.08], [0.25, 0.18, 0.2], [0.3, 0.12, 0.3]], 0.018);
  return pose(g, 0.5, 0.36, { fill: 0.86 });
}
export function mWrench(): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  // the open jaw at the top, the shank, the ring at the bottom
  s.moveTo(-0.07, -0.42); s.lineTo(-0.07, 0.36); s.absarc(0, 0.56, 0.2, PI * 1.32, PI * 0.82, true);
  s.lineTo(-0.1, 0.72); s.lineTo(-0.04, 0.55); s.lineTo(0.06, 0.55); s.lineTo(0.12, 0.72); s.absarc(0, 0.56, 0.2, PI * 0.18, -PI * 0.32, true);
  s.lineTo(0.07, -0.42); s.absarc(0, -0.58, 0.17, PI * 0.365, PI * 0.635, true); s.closePath();
  const ring = new THREE.Path(); ring.absarc(0, -0.58, 0.09, 0, TAU, true); s.holes.push(ring);
  put(g, mesh(extrude(s, 0.07, 0.025, 3, 24), M.chrome()), [0, 0, 0]);
  decal(g, textDecal('wr', '13', { w: 64, h: 48, fg: '#30343a', size: 0.7 }), 0.08, 0.06, [0, 0.08, 0.062], [0, 0, PI / 2]);
  decal(g, textDecal('wr2', 'Cr-V', { w: 128, h: 48, fg: '#30343a', size: 0.6 }), 0.2, 0.07, [0, -0.18, 0.062], [0, 0, PI / 2]);
  g.rotation.z = -0.6;
  return pose(g, 0.2, 0.3, { fill: 0.88 });
}

// ------------------------------------------------------------------ people, places, machines
export function mCrew(): THREE.Group {
  const g = new THREE.Group(), suit = M.fabric(0xe8e2d4), orange = M.paint(0xe06a24);
  put(g, mesh(lathe([[0, 0], [0.5, 0], [0.54, 0.08], [0.5, 0.3], [0.4, 0.42], [0.2, 0.48], [0, 0.48]], 48), suit), [0, 0, 0], [0, 0, 0], [1, 1, 0.72]);
  for (const s of [-1, 1]) put(g, mesh(rbox(0.1, 0.3, 0.12, 0.04), orange), [s * 0.4, 0.24, 0.1], [0, 0, s * 0.3]);
  put(g, mesh(rbox(0.3, 0.2, 0.06, 0.03), M.gun()), [0, 0.22, 0.33]);
  led(g, [-0.07, 0.24, 0.36], 0x50ff70, 0.022); led(g, [0.06, 0.24, 0.36], 0xffa020, 0.022);
  put(g, mesh(tor(0.3, 0.05, 12, 40), M.machined()), [0, 0.5, 0], [PI / 2, 0, 0]);
  put(g, mesh(sph(0.36, 48, 32), M.hull()), [0, 0.82, 0]);
  const v = put(g, mesh(new THREE.SphereGeometry(0.37, 48, 24, -0.9, 1.8, 0.95, 1.05), mat({ color: 0xf0c060, metal: 1, rough: 0.08, clear: 1 })), [0, 0.82, 0.0]); v.rotation.y = 0;
  put(g, mesh(rbox(0.06, 0.12, 0.06, 0.02), M.gun()), [0.37, 0.86, 0]);
  led(g, [0.37, 0.94, 0.02], 0xffffff, 0.025, [0, PI / 2, 0]);
  put(g, mesh(cyl(0.008, 0.008, 0.36, 6), M.steel()), [-0.24, 1.18, -0.1], [0, 0, 0.2]);
  put(g, mesh(sph(0.02, 8, 6), M.lamp(0xff4030, 3)), [-0.28, 1.36, -0.1]);
  decal(g, textDecal('crew', 'UNAA', { w: 128, h: 40, fg: '#1a3a6a', size: 0.7 }), 0.18, 0.055, [-0.2, 0.36, 0.3], [0, -0.35, 0]);
  return pose(g, 0.35, 0.2, { fill: 0.86 });
}
export function mHab(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(rbox(1.2, 0.1, 0.9, 0.03), M.dark()), [0, 0.05, 0]);
  put(g, mesh(rbox(1.0, 0.46, 0.7, 0.08, 4), M.hull(1)), [0, 0.33, 0]);
  put(g, mesh(new THREE.SphereGeometry(0.34, 40, 16, 0, TAU, 0, PI / 2), M.hull(1)), [-0.18, 0.55, 0], [0, 0, 0], [1, 0.62, 1]);
  put(g, mesh(rbox(0.32, 0.24, 0.36, 0.04), M.gun()), [0.33, 0.66, -0.1]);
  for (let i = 0; i < 3; i++) put(g, mesh(rbox(0.26, 0.015, 0.32, 0.005, 1), M.ink()), [0.33, 0.6 + i * 0.05, 0.09]);
  put(g, mesh(rbox(1.02, 0.07, 0.72, 0.03), M.paint(0xe06a24)), [0, 0.2, 0]);
  // door, windows lit from inside, seams, a mast
  put(g, mesh(rbox(0.2, 0.3, 0.04, 0.04), M.gun()), [-0.28, 0.27, 0.36]);
  put(g, mesh(rbox(0.04, 0.04, 0.02, 0.01), M.lamp(0x50ff70, 3)), [-0.15, 0.3, 0.385]);
  for (const x of [0.06, 0.3]) { put(g, mesh(rbox(0.16, 0.12, 0.04, 0.03), M.machined()), [x, 0.4, 0.35]); put(g, mesh(rbox(0.12, 0.08, 0.04, 0.02), M.lamp(0xffc870, 1.8)), [x, 0.4, 0.36]); }
  for (const x of [-0.08, 0.18]) seam(g, [x, 0.33, 0.352], 0.4, [0, 0, PI / 2], 0.008);
  rivetRow(g, [-0.44, 0.52, 0.352], [0.44, 0.52, 0.352], 9, 0.012);
  put(g, mesh(cyl(0.012, 0.012, 0.5, 8), M.steel()), [0.42, 0.95, -0.2]);
  put(g, mesh(sph(0.025, 10, 8), M.lamp(0xff4030, 4)), [0.42, 1.21, -0.2]);
  cable(g, [[0.5, 0.2, 0.2], [0.62, 0.08, 0.3], [0.7, 0.1, 0.42]], 0.018, M.rubber(), M.brass());
  return pose(g, 0.6, 0.42, { fill: 0.86 });
}
export function mDrone(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(rbox(0.42, 0.14, 0.42, 0.06, 4), M.paint(0xe8a030)), [0, 0.32, 0]);
  put(g, mesh(rbox(0.32, 0.08, 0.32, 0.04), M.gun()), [0, 0.42, 0]);
  put(g, mesh(rbox(0.36, 0.06, 0.3, 0.03), M.dark()), [0, 0.22, 0]);
  const cam = grp(g, [0, 0.18, 0.12]);
  put(cam, mesh(sph(0.08, 24, 16), M.gun()));
  put(cam, mesh(bcyl(0.045, 0.045, 0.04, 0.01, 20), M.lens()), [0, -0.01, 0.07], [PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + i * PI / 2, x = Math.cos(a) * 0.44, z = Math.sin(a) * 0.44;
    put(g, mesh(rbox(0.5, 0.05, 0.07, 0.02), M.carbon()), [x / 2, 0.34, z / 2], [0, -a, 0]);
    put(g, mesh(bcyl(0.06, 0.07, 0.1, 0.015, 20), M.gun()), [x, 0.36, z]);
    put(g, mesh(tor(0.2, 0.014, 8, 48), M.paint(0xe8a030)), [x, 0.42, z], [PI / 2, 0, 0]);
    const p = grp(g, [x, 0.43, z], [0, a * 1.7, 0]);
    for (const s of [0, PI]) put(p, mesh(rbox(0.34, 0.012, 0.05, 0.006, 1), M.ink()), [0, 0, 0], [0.12, s, 0]);
    put(g, mesh(rbox(0.04, 0.03, 0.02, 0.008), M.lamp(i < 2 ? 0x50ff60 : 0xff4030, 3)), [x * 1.18, 0.33, z * 1.18], [0, -a, 0]);
  }
  for (const s of [-1, 1]) put(g, mesh(tube([[s * 0.15, 0.2, -0.12], [s * 0.18, 0.06, -0.1], [s * 0.18, 0.02, 0.0], [s * 0.18, 0.06, 0.1], [s * 0.15, 0.2, 0.12]], 0.015, 24, 6), M.steel()));
  return pose(g, 0.55, 0.42, { fill: 0.86 });
}
void hazardTex; void cone;
