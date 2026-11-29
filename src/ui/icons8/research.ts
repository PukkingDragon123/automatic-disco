// ICONS v8 · RESEARCH ATLAS MODELS: one detailed studio model per research / quest icon name (src/research/art/
// icons.json) that has no model elsewhere in icons8, so the skill tree, its cards, the lane tabs, the bond meter, the
// tracker and the talk choices show real manufactured or natural objects. Families by colour: machines in yellow
// enamel and steel, power in blue and copper, life in greens and flesh, materials in their own metal or stone.
import * as THREE from 'three';
import { M, mat } from './mats';
import { PI, TAU, put, mesh, grp, rbox, bcyl, cyl, sph, tor, cone, lathe, extrude, roundPoly, roundRect, tube, gear, screw, bolt, rivet, rivetRow, seam, led, knurl, cable, canvasTex, decal, wrapDecal, textDecal, hazardTex, rockGeo, peakGeo, type V3 } from './kit';
import { buildToolModel } from '../../tools/models';
import { mBuild } from './dock';
import { pbrify } from './studio';

const pose = (g: THREE.Group, yaw = 0.55, pitch = 0.4, extra: Record<string, number> = {}) => { g.userData.iconPose = { yaw, pitch, fill: 0.86, ...extra }; return g; };
const Y = () => M.paint(0xe8a828), STL = () => M.steel(), RED = () => M.enamel(0xd42a1a);
const steam = (k = 0.9) => mat({ color: 0xf2f4f6, rough: 0.9, opacity: k, sheen: 0.4 });
const smoke = () => mat({ color: 0x6a6662, rough: 0.95, opacity: 0.9 });
const flameM = (c: number, k = 3) => mat({ color: c, emissive: c, emissiveK: k, rough: 0.6, opacity: 0.92, depthWrite: false });
/** a teardrop flame tongue (axis Y) */
const tongue = (r: number, h: number) => lathe([[0, 0], [r * 0.8, h * 0.08], [r, h * 0.25], [r * 0.7, h * 0.55], [r * 0.25, h * 0.85], [0, h]], 24);
function tool(id: string, yaw: number, pitch: number): THREE.Group {
  const t = buildToolModel(id, { lod: 'hero', level: 2 }); const g = new THREE.Group();
  if (t) g.add(pbrify(t));
  return pose(g, yaw, pitch);
}

export const RESEARCH8: Record<string, () => THREE.Group> = {
  arm: () => {
    const g = new THREE.Group();
    put(g, mesh(bcyl(0.36, 0.4, 0.1, 0.02, 40), M.gun()), [0, 0.05, 0]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; bolt(g, [Math.cos(a) * 0.32, 0.1, Math.sin(a) * 0.32], 0.02, [-PI / 2, 0, 0]); }
    put(g, mesh(bcyl(0.2, 0.24, 0.18, 0.02, 32), Y()), [0, 0.19, 0]);
    put(g, mesh(rbox(0.2, 0.52, 0.16, 0.05), Y()), [0.08, 0.48, 0], [0, 0, -0.35]);
    put(g, mesh(bcyl(0.11, 0.11, 0.24, 0.02, 24), M.machined()), [0.17, 0.72, 0], [PI / 2, 0, 0]);
    put(g, mesh(rbox(0.5, 0.14, 0.13, 0.04), Y()), [0.4, 0.82, 0], [0, 0, 0.35]);
    put(g, mesh(bcyl(0.035, 0.035, 0.36, 0.008, 12), M.chrome()), [0.2, 0.5, 0.11], [0, 0, -0.1]);
    put(g, mesh(bcyl(0.05, 0.05, 0.2, 0.01, 16), M.dark()), [0.16, 0.36, 0.11], [0, 0, -0.1]);
    put(g, mesh(bcyl(0.07, 0.07, 0.18, 0.015, 20), M.machined()), [0.64, 0.92, 0], [PI / 2, 0, 0]);
    const hd = grp(g, [0.7, 0.82, 0], [0, 0, -0.5]);
    put(hd, mesh(rbox(0.14, 0.1, 0.16, 0.03), M.gun()));
    for (const s of [-1, 1]) put(hd, mesh(rbox(0.035, 0.16, 0.05, 0.012), STL()), [0, -0.12, s * 0.05], [s * 0.2, 0, 0]);
    cable(g, [[-0.05, 0.25, 0.12], [-0.1, 0.55, 0.12], [0.2, 0.86, 0.1]], 0.018);
    led(g, [0, 0.22, 0.24], 0x50ff60, 0.022, [0, 0, 0]);
    return pose(g, 0.45, 0.3);
  },
  armsocket: () => {
    const g = new THREE.Group(), hex: [number, number][] = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; hex.push([Math.cos(a) * 0.55, Math.sin(a) * 0.55]); }
    put(g, mesh(extrude(roundPoly(hex, 0.05), 0.12, 0.03, 3), M.gun(1.2)), [0, 0.06, 0], [-PI / 2, 0, 0]);
    put(g, mesh(bcyl(0.3, 0.32, 0.1, 0.02, 48), M.brass()), [0, 0.16, 0]);
    put(g, mesh(cyl(0.22, 0.22, 0.04, 48), M.hole()), [0, 0.2, 0]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; put(g, mesh(cyl(0.018, 0.018, 0.06, 10), M.gold()), [Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15]); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; put(g, mesh(rbox(0.1, 0.05, 0.06, 0.015), M.chrome()), [Math.cos(a) * 0.3, 0.23, Math.sin(a) * 0.3], [0, -a, 0]); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + PI / 6; bolt(g, [Math.cos(a) * 0.44, 0.13, Math.sin(a) * 0.44], 0.025, [-PI / 2, 0, 0]); }
    led(g, [0.36, 0.13, 0.2], 0x50e0ff, 0.025, [-PI / 2, 0, 0]);
    return pose(g, 0.4, 0.62);
  },
  auto: () => {
    const g = new THREE.Group();
    put(g, mesh(gear(0.42, 14, 0.12), STL()), [0, 0, 0]);
    put(g, mesh(bcyl(0.16, 0.16, 0.16, 0.02, 32), M.gun()), [0, 0, 0.02], [PI / 2, 0, 0]);
    put(g, mesh(sph(0.1, 24, 16), M.lamp(0x50ff90, 2.4)), [0, 0, 0.1]);
    const ar = mat({ color: 0x40e080, emissive: 0x20c060, emissiveK: 1.4, rough: 0.3, clear: 0.6 });
    for (const a0 of [0, PI]) { const r = grp(g, [0, 0, 0.12], [0, 0, a0]); put(r, mesh(tor(0.6, 0.05, 10, 48, PI * 0.75), ar)); put(r, mesh(cone(0.11, 0.18, 16), ar), [Math.cos(PI * 0.75) * 0.6, Math.sin(PI * 0.75) * 0.6, 0], [0, 0, PI * 0.75 + PI]); }
    return pose(g, 0.3, 0.2);
  },
  belt: () => {
    const g = new THREE.Group();
    for (const z of [-0.3, 0.3]) put(g, mesh(rbox(1.3, 0.12, 0.05, 0.02), Y()), [0, 0.36, z]);
    for (const x of [-0.55, 0.55]) for (const z of [-0.3, 0.3]) put(g, mesh(rbox(0.06, 0.36, 0.06, 0.015), M.gun()), [x, 0.18, z]);
    for (let i = 0; i < 8; i++) put(g, mesh(bcyl(0.05, 0.05, 0.56, 0.01, 16), M.machined()), [-0.56 + i * 0.16, 0.36, 0], [PI / 2, 0, 0]);
    put(g, mesh(rbox(1.24, 0.03, 0.54, 0.012), M.rubberB()), [0, 0.42, 0]);
    for (let i = 0; i < 12; i++) put(g, mesh(rbox(0.02, 0.012, 0.52, 0.004, 1), M.rubberB()), [-0.58 + i * 0.105, 0.44, 0]);
    put(g, mesh(rbox(0.34, 0.26, 0.3, 0.02), M.crate()), [0.15, 0.58, 0]);
    put(g, mesh(rbox(0.36, 0.04, 0.32, 0.01), M.woodD()), [0.15, 0.7, 0]);
    put(g, mesh(rbox(0.22, 0.22, 0.24, 0.02), M.paint(0x2a6ab0)), [-0.32, 0.56, 0.02]);
    for (const z of [-0.33, 0.33]) decal(g, hazardTex(), 0.4, 0.05, [-0.3, 0.36, z * 1.0 + (z > 0 ? 0.027 : -0.027)], [0, z > 0 ? 0 : PI, 0]);
    return pose(g, 0.6, 0.42);
  },
  blast: () => {
    const g = new THREE.Group();
    for (const [x, z] of [[-0.12, 0], [0.12, 0], [0, 0.17], [0, -0.17], [-0.2, 0.17], [0.2, 0.17]]) { put(g, mesh(bcyl(0.1, 0.1, 0.8, 0.012, 24), M.paint(0xc8301e)), [x, 0.42, z]); put(g, mesh(cyl(0.085, 0.085, 0.01, 20), M.paper()), [x, 0.825, z]); }
    for (const y of [0.22, 0.62]) put(g, mesh(cyl(0.33, 0.33, 0.07, 32), M.matte(0x2a2a2a, 0.7)), [0, y, 0.0], [0, 0, 0], [1, 1, 0.82]);
    put(g, mesh(rbox(0.24, 0.16, 0.08, 0.02), M.gun()), [0, 0.42, 0.3]);
    put(g, mesh(rbox(0.12, 0.05, 0.02, 0.01), mat({ color: 0x102010, emissive: 0xff3020, emissiveK: 2, rough: 0.2 })), [0, 0.45, 0.345]);
    led(g, [0.08, 0.38, 0.34], 0xff3020, 0.016);
    for (const [c, x] of [[0xd42a1a, -0.05], [0x2a6ab0, 0.05]] as [number, number][]) put(g, mesh(tube([[x, 0.82, 0.05], [x * 3, 1.0, 0.2], [x * 4, 0.8, 0.36], [x, 0.5, 0.34]], 0.012, 24, 6), M.matte(c, 0.5)));
    return pose(g, 0.4, 0.3);
  },
  brain: () => {
    const g = new THREE.Group(), pink = M.flesh(0xe89aa0);
    for (const [x, y, z, r, s] of [[-0.17, 0.42, 0, 0.3, 1], [0.17, 0.42, 0, 0.3, 2], [-0.14, 0.52, 0.14, 0.22, 3], [0.14, 0.54, -0.1, 0.22, 4], [0.02, 0.3, 0.2, 0.2, 5], [-0.2, 0.32, -0.14, 0.2, 6]]) put(g, mesh(rockGeo(r, s, { rough: 0.12, smooth: true, detail: 3 }), pink), [x, y, z], [0, 0, 0], [1, 0.9, 1.15]);
    for (let i = 0; i < 9; i++) { const a = i * 0.7; put(g, mesh(tube([[Math.cos(a) * 0.25, 0.45 + Math.sin(i) * 0.15, Math.sin(a) * 0.3], [Math.cos(a + 0.4) * 0.3, 0.5 + Math.cos(i) * 0.12, Math.sin(a + 0.4) * 0.32], [Math.cos(a + 0.8) * 0.26, 0.42, Math.sin(a + 0.8) * 0.33]], 0.02, 10, 5), M.flesh(0xc87078))); }
    put(g, mesh(rbox(0.04, 0.4, 0.62, 0.02), M.flesh(0xb86068)), [0, 0.56, 0]);
    put(g, mesh(tor(0.34, 0.03, 8, 48, PI), M.chrome()), [0, 0.42, 0], [0, PI / 2, 0], [1, 1.1, 1]);
    for (const s of [-1, 1]) led(g, [s * 0.36, 0.42, 0.02], 0x50e0ff, 0.03, [0, s * PI / 2, 0]);
    put(g, mesh(bcyl(0.07, 0.1, 0.22, 0.02, 16), M.flesh(0xc87078)), [0, 0.12, -0.05]);
    return pose(g, 0.5, 0.25);
  },
  bubbles: () => {
    const g = new THREE.Group();
    put(g, mesh(bcyl(0.2, 0.24, 0.1, 0.02, 32), M.gun()), [0, 0.05, 0]);
    put(g, mesh(cyl(0.12, 0.12, 0.02, 24), M.hole()), [0, 0.105, 0]);
    for (const [x, y, z, r] of [[0, 0.36, 0, 0.2], [0.26, 0.66, 0.05, 0.15], [-0.18, 0.78, -0.02, 0.12], [0.1, 1.02, 0.02, 0.09], [-0.06, 0.2, 0.1, 0.07]]) {
      put(g, mesh(sph(r, 32, 20), mat({ color: 0xbfe8ff, rough: 0.02, metal: 0.2, opacity: 0.4, env: 2.5, clear: 1 })), [x, y, z]);
      put(g, mesh(sph(r * 0.22, 10, 8), M.matte(0xffffff, 0.2)), [x - r * 0.4, y + r * 0.45, z + r * 0.6]);
    }
    decal(g, textDecal('o2b', 'O2', { w: 96, h: 64, fg: '#e8f6ff', size: 0.8 }), 0.18, 0.12, [0, 0.36, 0.205]);
    return pose(g, 0.3, 0.2);
  },
  capacitor: () => {
    const g = new THREE.Group(), sl = canvasTex('capsl', 256, 128, (c, w, h) => { c.fillStyle = '#1d4a9a'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8dee8'; c.fillRect(w * 0.7, 0, w * 0.12, h); c.fillStyle = '#1d4a9a'; c.font = '900 22px Arial'; for (let y = 16; y < h; y += 28) c.fillText('−', w * 0.73, y); c.fillStyle = '#e8eef6'; c.font = '700 24px Arial'; c.fillText('4700µF', 20, h * 0.4); c.fillText('63V', 20, h * 0.75); });
    const cap = (x: number, z: number, r: number, h: number) => {
      const c = grp(g, [x, 0, z]);
      put(c, mesh(bcyl(r, r, h, r * 0.15, 40), new THREE.MeshPhysicalMaterial({ map: sl, roughness: 0.35, clearcoat: 0.8 })), [0, h / 2 + 0.06, 0]);
      put(c, mesh(cyl(r * 0.94, r * 0.94, 0.012, 40), M.machined()), [0, h + 0.065, 0]);
      for (const a of [0, PI / 2]) put(c, mesh(rbox(r * 1.6, 0.01, 0.016, 0.004, 1), M.dark()), [0, h + 0.072, 0], [0, a, 0]);
      for (const s of [-1, 1]) put(c, mesh(cyl(0.012, 0.012, 0.12, 8), M.chrome()), [s * r * 0.4, 0.0, 0]);
    };
    cap(-0.12, 0, 0.26, 0.8); cap(0.34, 0.24, 0.14, 0.42);
    put(g, mesh(rbox(1.0, 0.04, 0.8, 0.01), M.matte(0x1a6a3a, 0.5)), [0.06, -0.04, 0.1]);
    return pose(g, 0.45, 0.32);
  },
  chip: () => {
    const g = new THREE.Group();
    put(g, mesh(rbox(1.1, 0.05, 1.1, 0.02), M.matte(0x186a36, 0.45, 0.1)), [0, 0.025, 0]);
    for (let i = 0; i < 9; i++) put(g, mesh(rbox(0.02, 0.006, 0.5, 0.002, 1), M.gold()), [-0.4 + i * 0.1, 0.052, 0.4 + (i % 3) * 0.02], [0, 0, 0]);
    put(g, mesh(rbox(0.6, 0.1, 0.6, 0.02), M.matte(0x18181c, 0.4, 0.1)), [0, 0.11, 0]);
    put(g, mesh(cyl(0.03, 0.03, 0.005, 16), M.matte(0x303034, 0.6)), [-0.2, 0.162, -0.2]);
    for (let i = 0; i < 7; i++) for (let s = 0; s < 4; s++) { const p = -0.24 + i * 0.08, a = (s * PI) / 2; put(g, mesh(rbox(0.035, 0.03, 0.1, 0.008), M.chrome()), [Math.sin(a) * 0.33 + Math.cos(a) * p, 0.07, Math.cos(a) * 0.33 - Math.sin(a) * p], [0, a, 0]); }
    decal(g, textDecal('chip', 'U-07', { w: 128, h: 64, fg: '#c8c8cc', size: 0.6 }), 0.3, 0.15, [0.04, 0.162, 0.08], [-PI / 2, 0, 0]);
    return pose(g, 0.5, 0.75);
  },
  claw: () => {
    const g = new THREE.Group();
    put(g, mesh(bcyl(0.24, 0.26, 0.24, 0.03, 40), Y()), [0, 1.0, 0]);
    put(g, mesh(bcyl(0.06, 0.06, 0.3, 0.01, 16), M.chrome()), [0, 1.26, 0]);
    put(g, mesh(tor(0.1, 0.03, 8, 24), STL()), [0, 1.44, 0]);
    for (let i = 0; i < 4; i++) put(g, mesh(rbox(0.02, 0.18, 0.06, 0.005), M.ink()), [Math.cos(i * PI / 2) * 0.25, 1.0, Math.sin(i * PI / 2) * 0.25], [0, -i * PI / 2, 0]);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU, f = grp(g, [Math.cos(a) * 0.18, 0.88, Math.sin(a) * 0.18], [0, -a, 0]);
      put(f, mesh(rbox(0.08, 0.38, 0.09, 0.03), M.gun()), [0.1, -0.16, 0], [0, 0, 0.45]);
      put(f, mesh(bcyl(0.045, 0.045, 0.11, 0.01, 16), M.machined()), [0.18, -0.33, 0], [PI / 2, 0, 0]);
      put(f, mesh(rbox(0.07, 0.34, 0.08, 0.025), STL()), [0.14, -0.5, 0], [0, 0, -0.4]);
      put(f, mesh(cone(0.04, 0.12, 12), M.dark()), [0.07, -0.69, 0], [0, 0, PI - 0.4]);
    }
    return pose(g, 0.4, 0.25);
  },
  drill: () => tool('drill', 0.6, 0.35),
  harvesterTool: () => tool('sampler', 0.6, 0.35),
  scanner: () => tool('scanner', 0.6, 0.35),
  drop: () => {
    const g = new THREE.Group(), w = mat({ color: 0x4ab0f0, rough: 0.03, metal: 0.1, opacity: 0.86, env: 2.2, clear: 1, emissive: 0x0a3a6a, emissiveK: 0.6 });
    put(g, mesh(lathe([[0, 0], [0.24, 0.04], [0.34, 0.2], [0.33, 0.38], [0.22, 0.62], [0.1, 0.86], [0, 1.0]], 48), w), [0, 0.12, 0]);
    put(g, mesh(sph(0.06, 16, 12), M.matte(0xffffff, 0.1)), [-0.14, 0.58, 0.22]);
    put(g, mesh(tor(0.42, 0.02, 8, 48), w), [0, 0.04, 0], [PI / 2, 0, 0], [1, 1, 0.6]);
    for (const [x, z] of [[0.5, 0.1], [-0.46, 0.18], [0.3, -0.3]]) put(g, mesh(sph(0.04, 12, 10), w), [x, 0.06, z]);
    return pose(g, 0.3, 0.25);
  },
  factory: () => {
    const g = new THREE.Group();
    put(g, mesh(rbox(1.2, 0.08, 0.8, 0.02), M.dark()), [0, 0.04, 0]);
    put(g, mesh(rbox(1.0, 0.5, 0.62, 0.03), M.paint(0xb05a34, 1.5)), [0, 0.33, 0]);
    for (let i = 0; i < 3; i++) { const r = put(g, mesh(extrude(roundPoly([[0, 0], [0.33, 0], [0.33, 0.24]], 0.01), 0.64, 0.01, 1), M.galv()), [-0.5 + i * 0.33, 0.58, 0], [0, 0, 0]); r.rotation.y = 0; put(g, mesh(rbox(0.01, 0.2, 0.6, 0.004, 1), M.lamp(0xffd080, 1.6)), [-0.17 + i * 0.33 - 0.005, 0.68, 0], [0, 0, 0]); }
    put(g, mesh(bcyl(0.08, 0.1, 0.8, 0.01, 20), M.paint(0x8a3a24)), [0.36, 0.95, -0.18]);
    for (const y of [1.05, 1.25]) put(g, mesh(tor(0.085, 0.012, 6, 20), STL()), [0.36, y, -0.18], [PI / 2, 0, 0]);
    for (const [x, y, r] of [[0.38, 1.45, 0.12], [0.46, 1.62, 0.1], [0.4, 1.78, 0.08]]) put(g, mesh(sph(r, 14, 10), smoke()), [x, y, -0.18]);
    put(g, mesh(rbox(0.26, 0.3, 0.04, 0.02), M.gun()), [-0.25, 0.23, 0.32]);
    for (let i = 0; i < 4; i++) put(g, mesh(rbox(0.24, 0.01, 0.01, 0.003, 1), M.ink()), [-0.25, 0.14 + i * 0.06, 0.345]);
    for (const x of [0.1, 0.32]) { put(g, mesh(rbox(0.16, 0.12, 0.03, 0.02), M.machined()), [x, 0.36, 0.315]); put(g, mesh(rbox(0.12, 0.08, 0.03, 0.015), M.lamp(0xffc870, 1.6)), [x, 0.36, 0.322]); }
    decal(g, hazardTex(), 0.3, 0.05, [-0.25, 0.42, 0.312]);
    return pose(g, 0.55, 0.35);
  },
  fibre: () => {
    const g = new THREE.Group();
    put(g, mesh(cyl(0.3, 0.3, 0.56, 48), mat({ tex: 'fabric_grey', color: 0xe8d8a0, rough: 0.9, scale: [6, 3], sheen: 0.8 })), [0, 0.38, 0]);
    for (let i = 0; i < 14; i++) put(g, mesh(tor(0.302, 0.012, 6, 48), M.fabric(i % 2 ? 0xd8c080 : 0xe8d090)), [0, 0.12 + i * 0.038, 0], [PI / 2, 0, 0]);
    for (const y of [0.07, 0.69]) put(g, mesh(bcyl(0.42, 0.42, 0.08, 0.02, 48), M.wood(1)), [0, y, 0]);
    put(g, mesh(cyl(0.08, 0.08, 0.72, 20), M.woodD()), [0, 0.38, 0]);
    put(g, mesh(tube([[0.3, 0.4, 0.05], [0.5, 0.3, 0.3], [0.55, 0.05, 0.5]], 0.012, 24, 6), M.fabric(0xe8d090)));
    return pose(g, 0.5, 0.35);
  },
  flame: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; put(g, mesh(rockGeo(0.09, i + 1, { detail: 0 }), M.rock()), [Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4]); }
    for (const a of [0, 1.1, 2.2]) put(g, mesh(bcyl(0.06, 0.07, 0.7, 0.01, 12), M.bark(0.4)), [0, 0.08, 0], [PI / 2 - 0.15, a, 0]);
    put(g, mesh(tongue(0.24, 0.8), flameM(0xff6a10, 2.4)), [0, 0.1, 0]);
    put(g, mesh(tongue(0.16, 0.6), flameM(0xffb020, 2.8)), [0.04, 0.1, 0.06]);
    put(g, mesh(tongue(0.08, 0.36), flameM(0xfff0b0, 3.2)), [0.03, 0.1, 0.1]);
    for (const [x, y] of [[0.16, 0.8], [-0.12, 0.95], [0.06, 1.05]]) put(g, mesh(sph(0.018, 8, 6), M.lamp(0xffa020, 4)), [x, y, 0.05]);
    return pose(g, 0.5, 0.3);
  },
  furnace: () => {
    const g = new THREE.Group(), brick = mat({ tex: 'p_brick_fire', metal: 0, rough: 0.85, scale: 2 });
    put(g, mesh(rbox(0.9, 0.7, 0.72, 0.04), brick), [0, 0.35, 0]);
    put(g, mesh(rbox(0.96, 0.08, 0.78, 0.02), M.iron()), [0, 0.74, 0]);
    const mouth = new THREE.Shape(); mouth.moveTo(-0.2, 0); mouth.lineTo(-0.2, 0.14); mouth.absarc(0, 0.14, 0.2, PI, 0, true); mouth.lineTo(0.2, 0); mouth.closePath();
    put(g, mesh(extrude(mouth, 0.04, 0.02, 2), M.iron()), [0, 0.12, 0.36]);
    put(g, mesh(extrude(mouth, 0.02, 0, 1), M.lamp(0xff6a10, 3)), [0, 0.12, 0.37], [0, 0, 0], [0.82, 0.82, 1]);
    put(g, mesh(bcyl(0.12, 0.14, 0.6, 0.01, 20), M.iron()), [0.22, 1.05, -0.12]);
    for (const [x, y, r] of [[0.24, 1.44, 0.12], [0.32, 1.62, 0.1]]) put(g, mesh(sph(r, 14, 10), smoke()), [x, y, -0.12]);
    const mo = grp(g, [-0.25, 0.0, 0.52]);
    put(mo, mesh(rbox(0.4, 0.08, 0.2, 0.02), M.iron()), [0, 0.04, 0]);
    put(mo, mesh(rbox(0.32, 0.03, 0.14, 0.01), M.lamp(0xffa030, 2.6)), [0, 0.08, 0]);
    for (const x of [-0.3, 0.3]) screw(g, [x, 0.6, 0.362], 0.025);
    return pose(g, 0.5, 0.32);
  },
  gauge: () => {
    const g = new THREE.Group();
    const face = canvasTex('gauge8', 256, 256, (c, w) => {
      const m = w / 2; c.fillStyle = '#f4efe2'; c.beginPath(); c.arc(m, m, m, 0, TAU); c.fill();
      c.lineWidth = 16; c.strokeStyle = '#30a040'; c.beginPath(); c.arc(m, m, m * 0.72, PI * 0.75, PI * 1.6); c.stroke(); c.strokeStyle = '#e8a020'; c.beginPath(); c.arc(m, m, m * 0.72, PI * 1.6, PI * 2.0); c.stroke(); c.strokeStyle = '#d02a1a'; c.beginPath(); c.arc(m, m, m * 0.72, PI * 2.0, PI * 2.25); c.stroke();
      c.strokeStyle = '#111'; for (let i = 0; i <= 20; i++) { const t = PI * 0.75 + (i / 20) * PI * 1.5; c.lineWidth = i % 5 ? 2 : 5; c.beginPath(); c.moveTo(m + Math.cos(t) * m * 0.62, m + Math.sin(t) * m * 0.62); c.lineTo(m + Math.cos(t) * m * 0.86, m + Math.sin(t) * m * 0.86); c.stroke(); }
      c.fillStyle = '#222'; c.font = '700 26px Arial'; c.textAlign = 'center'; c.fillText('kPa', m, m * 1.45);
    });
    put(g, mesh(bcyl(0.56, 0.56, 0.16, 0.03, 64), M.brass()), [0, 0, 0], [PI / 2, 0, 0]);
    put(g, mesh(new THREE.CircleGeometry(0.48, 64), new THREE.MeshStandardMaterial({ map: face, roughness: 0.5 })), [0, 0, 0.081]);
    put(g, mesh(extrude(roundPoly([[-0.025, 0], [0.025, 0], [0.006, 0.4], [-0.006, 0.4]], 0.004), 0.015, 0.004, 1), M.enamel(0xc8201a)), [0, 0, 0.1], [0, 0, -0.9]);
    put(g, mesh(bcyl(0.05, 0.05, 0.04, 0.01, 20), M.ink()), [0, 0, 0.1], [PI / 2, 0, 0]);
    put(g, mesh(sph(0.5, 48, 12), M.glass(0xffffff, 0.12)), [0, 0, 0.0], [0, 0, 0], [1, 1, 0.22]);
    put(g, mesh(bcyl(0.08, 0.08, 0.26, 0.015, 6), M.brass()), [0, -0.66, -0.0]);
    put(g, mesh(bcyl(0.05, 0.05, 0.2, 0.01, 16), M.copper()), [0, -0.84, 0]);
    return pose(g, 0.3, 0.15);
  },
  harvester: () => {
    const g = new THREE.Group(), gr = M.paint(0x4a8a3a, 1.2);
    put(g, mesh(rbox(0.9, 0.36, 0.52, 0.05), gr), [0, 0.42, 0]);
    put(g, mesh(rbox(0.36, 0.34, 0.46, 0.05), M.gun()), [-0.2, 0.76, 0]);
    put(g, mesh(rbox(0.3, 0.26, 0.48, 0.03), mat({ color: 0x2a5a78, metal: 0.4, rough: 0.05, clear: 1, emissive: 0x103040, emissiveK: 0.5 })), [-0.2, 0.78, 0]);
    for (const [x, z, r] of [[-0.3, 0.3, 0.2], [0.3, 0.3, 0.16], [-0.3, -0.3, 0.2], [0.3, -0.3, 0.16]]) { put(g, mesh(bcyl(r, r, 0.12, 0.03, 32), M.rubberB()), [x, r, z], [PI / 2, 0, 0]); put(g, mesh(cyl(r * 0.55, r * 0.55, 0.13, 20), Y()), [x, r, z], [PI / 2, 0, 0]); }
    put(g, mesh(rbox(0.2, 0.22, 0.86, 0.03), Y()), [0.58, 0.24, 0]);
    put(g, mesh(cyl(0.09, 0.09, 0.8, 16), M.machined()), [0.6, 0.18, 0], [PI / 2, 0, 0]);
    for (let i = 0; i < 6; i++) put(g, mesh(rbox(0.04, 0.16, 0.02, 0.005), STL()), [0.68, 0.18, -0.35 + i * 0.14], [0, 0, 0.3]);
    put(g, mesh(bcyl(0.05, 0.05, 0.36, 0.01, 12), M.dark()), [-0.36, 0.86, -0.18]);
    led(g, [-0.2, 0.95, 0.0], 0xffa020, 0.03, [-PI / 2, 0, 0]);
    return pose(g, 0.6, 0.35);
  },
  heart: () => {
    const g = new THREE.Group(), red = mat({ color: 0xc8201a, rough: 0.28, clear: 0.8, sheen: 0.3 });
    const s = new THREE.Shape(); s.moveTo(0, -0.42); s.bezierCurveTo(0.12, -0.3, 0.46, -0.08, 0.46, 0.16); s.bezierCurveTo(0.46, 0.38, 0.24, 0.48, 0.12, 0.44); s.bezierCurveTo(0.04, 0.42, 0.0, 0.34, 0, 0.3); s.bezierCurveTo(0, 0.34, -0.04, 0.42, -0.12, 0.44); s.bezierCurveTo(-0.24, 0.48, -0.46, 0.38, -0.46, 0.16); s.bezierCurveTo(-0.46, -0.08, -0.12, -0.3, 0, -0.42);
    put(g, mesh(extrude(s, 0.2, 0.12, 6, 32), red), [0, 0.5, 0]);
    put(g, mesh(sph(0.05, 12, 10), M.matte(0xffffff, 0.15)), [-0.22, 0.74, 0.22]);
    return pose(g, 0.3, 0.12);
  },
  hive: () => {
    const g = new THREE.Group(), straw = mat({ color: 0xd8a848, rough: 0.8, sheen: 0.6 });
    put(g, mesh(rbox(0.9, 0.08, 0.9, 0.02), M.woodD()), [0, 0.04, 0]);
    for (let i = 0; i < 7; i++) { const r = 0.44 * Math.cos((i / 7) * PI * 0.48); put(g, mesh(tor(r, 0.07, 10, 48), straw), [0, 0.13 + i * 0.12, 0], [PI / 2, 0, 0]); }
    put(g, mesh(sph(0.12, 16, 12), straw), [0, 0.95, 0]);
    put(g, mesh(rbox(0.16, 0.08, 0.08, 0.03), M.hole()), [0, 0.12, 0.42]);
    for (const [x, y, z] of [[0.5, 0.6, 0.2], [0.36, 0.86, 0.32], [-0.48, 0.74, 0.18]]) { const b = grp(g, [x, y, z]); put(b, mesh(sph(0.05, 12, 8), M.matte(0xf0b020, 0.5)), [0, 0, 0], [0, 0, 0], [1.4, 1, 1]); put(b, mesh(rbox(0.02, 0.07, 0.07, 0.01, 1), M.ink()), [0, 0, 0]); for (const s of [-1, 1]) put(b, mesh(sph(0.04, 8, 6), mat({ color: 0xe8f4ff, rough: 0.1, opacity: 0.6 })), [0, 0.04, s * 0.04], [0, 0, 0], [0.6, 0.3, 1]); }
    return pose(g, 0.4, 0.3);
  },
  ingot: () => {
    const g = new THREE.Group(), ing = mat({ color: 0xd8dce2, metal: 1, rough: 0.22, env: 1.6 }), cu = mat({ color: 0xe89060, metal: 1, rough: 0.25, env: 1.6 });
    // a trapezoid bar (wide foot, narrow top), bevelled, laid along z
    const bar = extrude(roundPoly([[-0.2, 0], [0.2, 0], [0.15, 0.16], [-0.15, 0.16]], 0.02), 0.62, 0.025, 2);
    for (const [x, y, z, ry, m] of [[-0.22, 0, 0, 0, ing], [0.22, 0, 0, 0, ing], [0, 0.185, 0, PI / 2, cu]] as [number, number, number, number, THREE.Material][]) put(g, mesh(bar, m), [x, y, z], [0, ry, 0]);
    decal(g, textDecal('ing', 'Fe', { w: 64, h: 64, fg: '#4a4e54', size: 0.7 }), 0.11, 0.11, [-0.22, 0.08, 0.338], [0, 0, 0], { metal: 0.8 });
    decal(g, textDecal('ing2', 'Cu', { w: 64, h: 64, fg: '#6a3a20', size: 0.7 }), 0.11, 0.11, [0.1, 0.373, 0], [-PI / 2, 0, 0], { metal: 0.8 });
    return pose(g, 0.6, 0.48);
  },
  wheat: () => {
    const g = new THREE.Group(), stalk = M.matte(0xd8b060, 0.6), grain = mat({ color: 0xe8b850, rough: 0.5, sheen: 0.4 });
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.13, x = (i - 3) * 0.05, top: V3 = [x + Math.sin(a) * 0.9, 0.95 + Math.cos(a) * 0.02, (i % 2) * 0.05];
      put(g, mesh(tube([[x * 0.3, 0, 0], [x * 0.6 + Math.sin(a) * 0.4, 0.45, 0], top], 0.014, 16, 5), stalk));
      const ear = grp(g, top, [0, 0, -a]);
      for (let k = 0; k < 7; k++) for (const s of [-1, 1]) put(ear, mesh(sph(0.04, 10, 8), grain), [s * 0.028, k * 0.05, 0], [0, 0, s * 0.4], [0.75, 1.3, 0.75]);
      put(ear, mesh(cyl(0.004, 0.002, 0.18, 4), stalk), [0, 0.42, 0]);
    }
    put(g, mesh(tor(0.08, 0.025, 8, 24), M.matte(0xb02a1a, 0.6)), [0, 0.32, 0], [PI / 2, 0, 0], [1.2, 1, 1]);
    return pose(g, 0.3, 0.2);
  },
  log: () => {
    const g = new THREE.Group();
    const end = canvasTex('endgrain', 256, 256, (c, w) => { const m = w / 2; c.fillStyle = '#c89a60'; c.fillRect(0, 0, w, w); for (let r = 8; r < m; r += 7 + (r % 3)) { c.strokeStyle = r % 2 ? '#a87a44' : '#b88a50'; c.lineWidth = 2; c.beginPath(); c.arc(m + 3, m - 2, r, 0, TAU); c.stroke(); } c.strokeStyle = '#6a4a28'; c.lineWidth = 3; c.beginPath(); c.moveTo(m, m); c.lineTo(m + 40, m - 70); c.stroke(); });
    const lg = (pos: V3, ry: number, r: number) => { const l = grp(g, pos, [0, ry, PI / 2]); put(l, mesh(cyl(r, r * 1.05, 1.1, 24), M.bark(0.6))); for (const s of [-1, 1]) put(l, mesh(new THREE.CircleGeometry(r * 0.96, 32), new THREE.MeshStandardMaterial({ map: end, roughness: 0.8 })), [0, s * 0.551, 0], [s * -PI / 2, 0, 0]); };
    lg([0, 0.22, 0.2], 0.1, 0.22); lg([0, 0.22, -0.26], -0.08, 0.2); lg([0, 0.58, -0.02], 0.0, 0.2);
    put(g, mesh(rbox(0.06, 0.2, 0.02, 0.005), M.leaf(0x8ac060)), [0.3, 0.8, 0.0], [0, 0, 0.4]);
    return pose(g, 0.85, 0.32);
  },
  moon: () => {
    const g = new THREE.Group();
    const tx = canvasTex('moon8b', 256, 128, (c, w, h) => { const img = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w * TAU, v = y / h * PI; const px = Math.cos(u) * Math.sin(v), py = Math.cos(v), pz = Math.sin(u) * Math.sin(v); let k = 150 + (rockN(px * 3, py * 3, pz * 3) - 0.5) * 90; const cr = rockN(px * 8 + 9, py * 8, pz * 8); if (cr > 0.68) k -= 50; else if (cr > 0.64) k += 30; const i = (y * w + x) * 4; img.data[i] = k; img.data[i + 1] = k * 0.98; img.data[i + 2] = k * 0.95; img.data[i + 3] = 255; } c.putImageData(img, 0, 0); });
    put(g, mesh(sph(0.5, 64, 40), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 })), [0, 0.5, 0], [0.3, 0.6, 0]);
    put(g, mesh(tor(0.72, 0.012, 6, 96), M.lamp(0xa8c8ff, 1)), [0, 0.5, 0], [PI / 2 - 0.35, 0, 0.2]);
    put(g, mesh(sph(0.05, 12, 10), M.lamp(0xffd070, 3)), [0.68, 0.62, 0.2]);
    return pose(g, 0.3, 0.2);
  },
  muscle: () => {
    // a flexed arm: upper arm with a bulging biceps, forearm up, a fist, a steel bracer with a lamp (bio + machine)
    const g = new THREE.Group(), sk = M.flesh(0xd89070), sk2 = M.flesh(0xc87a5c);
    put(g, mesh(tube([[-0.5, 0.1, 0], [-0.2, 0.12, 0], [0.12, 0.14, 0]], 0.13, 16, 16), sk));
    put(g, mesh(sph(0.2, 32, 20), sk), [-0.18, 0.24, 0.02], [0, 0, 0.1], [1.5, 0.85, 0.9]);
    put(g, mesh(sph(0.15, 24, 16), sk2), [-0.42, 0.1, 0], [0, 0, 0], [1, 1, 1]);
    put(g, mesh(tube([[0.12, 0.14, 0], [0.2, 0.4, 0], [0.22, 0.72, 0]], 0.11, 16, 16), sk));
    put(g, mesh(sph(0.13, 24, 16), sk), [0.12, 0.15, 0]);
    put(g, mesh(rbox(0.26, 0.24, 0.22, 0.09, 4), sk2), [0.23, 0.86, 0], [0, 0, -0.15]);
    for (let k = 0; k < 4; k++) put(g, mesh(rbox(0.05, 0.04, 0.06, 0.02, 2), sk), [0.14 + k * 0.06, 0.95, 0.1]);
    put(g, mesh(bcyl(0.135, 0.135, 0.2, 0.03, 32), M.steel()), [0.21, 0.52, 0]);
    for (const y of [0.44, 0.6]) put(g, mesh(tor(0.137, 0.012, 6, 32), M.dark()), [0.21, y, 0], [PI / 2, 0, 0]);
    led(g, [0.21, 0.52, 0.135], 0x50e0ff, 0.025);
    return pose(g, 0.15, 0.12);
  },
  nodes: () => {
    const g = new THREE.Group(), p: V3[] = [[-0.42, 0.3, 0.1], [0.42, 0.28, 0.12], [0, 0.82, -0.05], [0.05, 0.2, -0.36]];
    for (const q of p) { put(g, mesh(sph(0.13, 24, 16), M.lamp(0x40c8f0, 2)), q); put(g, mesh(tor(0.15, 0.025, 8, 32), M.chrome()), q, [PI / 2, 0, 0]); }
    for (const [a, b] of [[0, 1], [1, 2], [2, 0], [0, 3], [1, 3]]) { const A = p[a], B = p[b], m: V3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + 0.06, (A[2] + B[2]) / 2]; put(g, mesh(tube([A, m, B], 0.022, 16, 6), M.copper())); }
    return pose(g, 0.4, 0.3);
  },
  piston: () => {
    const g = new THREE.Group();
    put(g, mesh(bcyl(0.16, 0.16, 0.7, 0.02, 40), Y()), [0, 0.45, 0]);
    for (const y of [0.1, 0.8]) put(g, mesh(bcyl(0.19, 0.19, 0.08, 0.015, 40), M.gun()), [0, y, 0]);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; for (const y of [0.1, 0.8]) put(g, mesh(cyl(0.02, 0.02, 0.1, 6), M.chrome()), [Math.cos(a) * 0.17, y, Math.sin(a) * 0.17]); }
    put(g, mesh(bcyl(0.06, 0.06, 0.6, 0.01, 24), M.chrome()), [0, 1.1, 0]);
    put(g, mesh(rbox(0.16, 0.16, 0.12, 0.03), M.machined()), [0, 1.44, 0]);
    put(g, mesh(bcyl(0.05, 0.05, 0.16, 0.01, 16), M.dark()), [0, 1.44, 0], [PI / 2, 0, 0]);
    put(g, mesh(rbox(0.16, 0.16, 0.12, 0.03), M.machined()), [0, -0.02, 0]);
    cable(g, [[0.16, 0.7, 0.05], [0.32, 0.5, 0.1], [0.18, 0.2, 0.08]], 0.02, M.rubberB(), M.brass());
    return pose(g, 0.5, 0.25, { roll: 0.3 });
  },
  pole: () => {
    const g = new THREE.Group();
    put(g, mesh(bcyl(0.05, 0.065, 1.4, 0.01, 16), M.woodD(0.5)), [0, 0.7, 0]);
    for (const y of [1.2, 1.0]) { put(g, mesh(rbox(0.8, 0.05, 0.06, 0.01), M.woodD()), [0, y, 0]); for (const x of [-0.34, 0, 0.34]) { if (x === 0) continue; put(g, mesh(lathe([[0, 0], [0.04, 0], [0.05, 0.02], [0.03, 0.04], [0.045, 0.06], [0.025, 0.09], [0, 0.1]], 16), M.ceramic(0x6a8ab0)), [x, y + 0.03, 0]); } }
    for (const x of [-0.34, 0.34]) for (const y of [1.15, 0.95]) put(g, mesh(tube([[x, y + 0.08, -0.6], [x, y, 0], [x, y + 0.08, 0.6]], 0.008, 16, 4), M.ink()));
    put(g, mesh(rbox(0.14, 0.2, 0.1, 0.02), M.galv()), [0, 0.7, 0.08]);
    decal(g, hazardTex(), 0.12, 0.04, [0, 0.62, 0.131]);
    return pose(g, 0.5, 0.25);
  },
  regrow: () => {
    const g = new THREE.Group();
    put(g, mesh(lathe([[0, 0], [0.2, 0], [0.26, 0.26], [0.28, 0.28], [0, 0.28]], 32), M.paint(0xb0603a)), [0, 0, 0]);
    put(g, mesh(cyl(0.25, 0.25, 0.02, 32), M.soil()), [0, 0.27, 0]);
    put(g, mesh(tube([[0, 0.27, 0], [0.02, 0.45, 0], [-0.02, 0.62, 0]], 0.02, 12, 6), M.matte(0x5a9a3a, 0.6)));
    for (const s of [-1, 1]) put(g, mesh(sph(0.12, 20, 12), M.leaf(0x8ad060)), [s * 0.12, 0.6, 0], [0, 0, s * 0.5], [1.4, 0.35, 0.8]);
    const ar = mat({ color: 0x40e080, emissive: 0x20c060, emissiveK: 1.2, rough: 0.3 });
    const r = grp(g, [0, 0.45, 0], [PI / 2, 0, 0]);
    put(r, mesh(tor(0.5, 0.04, 8, 64, PI * 1.6), ar)); put(r, mesh(cone(0.09, 0.16, 16), ar), [0.5, 0, 0], [0, 0, 0]);
    return pose(g, 0.4, 0.4);
  },
  resin: () => {
    const g = new THREE.Group(), am = mat({ color: 0xe8901a, rough: 0.08, metal: 0, opacity: 0.85, emissive: 0x8a3a00, emissiveK: 0.6, clear: 1, env: 1.6 });
    put(g, mesh(lathe([[0, 0], [0.3, 0.04], [0.38, 0.22], [0.34, 0.46], [0.2, 0.7], [0.06, 0.92], [0, 0.98]], 48), am), [0, 0.04, 0]);
    const bug = grp(g, [0.02, 0.32, 0.05], [0.3, 0.5, 0.2]);
    put(bug, mesh(sph(0.06, 12, 10), M.matte(0x2a1a10, 0.4)), [0, 0, 0], [0, 0, 0], [1.6, 0.8, 0.9]);
    for (const s of [-1, 1]) put(bug, mesh(sph(0.05, 10, 8), mat({ color: 0xe8f4ff, rough: 0.2, opacity: 0.5 })), [0, 0.05, s * 0.06], [0, 0, 0], [1.2, 0.2, 0.7]);
    put(g, mesh(rbox(0.7, 0.06, 0.5, 0.02), M.bark(0.5)), [0, 0.02, 0]);
    return pose(g, 0.3, 0.2);
  },
  rods: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 7; i++) { const x = ((i % 4) - 1.5) * 0.12 + (i >= 4 ? 0.06 : 0), y = i >= 4 ? 0.22 : 0.1; put(g, mesh(bcyl(0.06, 0.06, 1.2, 0.012, 20), i % 3 === 1 ? M.copper() : M.chrome()), [x, y, 0], [PI / 2, 0, 0]); }
    for (const z of [-0.35, 0.35]) put(g, mesh(rbox(0.6, 0.32, 0.05, 0.08, 4), M.paint(0xd42a1a)), [0, 0.14, z]);
    return pose(g, 0.7, 0.45);
  },
  roots: () => {
    const g = new THREE.Group();
    put(g, mesh(bcyl(0.2, 0.26, 0.4, 0.04, 24), M.bark(0.5)), [0, 0.6, 0]);
    put(g, mesh(cyl(0.19, 0.19, 0.01, 24), mat({ tex: 'wood_light', color: 0xe8c890, rough: 0.8 })), [0, 0.805, 0]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; put(g, mesh(tube([[Math.cos(a) * 0.15, 0.5, Math.sin(a) * 0.15], [Math.cos(a) * 0.36, 0.3, Math.sin(a) * 0.36], [Math.cos(a + 0.2) * 0.55, 0.06, Math.sin(a + 0.2) * 0.55]], 0.05 - (i % 2) * 0.012, 16, 8), M.bark(0.4))); }
    put(g, mesh(cyl(0.6, 0.62, 0.06, 40), M.soil(1.5)), [0, 0.02, 0]);
    put(g, mesh(cone(0.05, 0.14, 8), M.leaf(0x8ad060)), [0.1, 0.85, 0.05]);
    return pose(g, 0.4, 0.3);
  },
  shaft: () => {
    const g = new THREE.Group();
    put(g, mesh(rbox(1.0, 0.06, 0.8, 0.02), M.soil(1.5)), [0, 0.03, 0]);
    put(g, mesh(rbox(0.4, 0.04, 0.4, 0.01), M.hole()), [0, 0.06, 0.1]);
    for (const s of [-1, 1]) { put(g, mesh(rbox(0.07, 1.2, 0.07, 0.015), M.woodD(0.5)), [s * 0.3, 0.6, 0.1], [0, 0, s * 0.2]); put(g, mesh(rbox(0.06, 0.9, 0.06, 0.015), M.woodD(0.5)), [s * 0.22, 0.5, -0.3], [0.4, 0, s * 0.15]); }
    put(g, mesh(rbox(0.6, 0.07, 0.07, 0.015), M.woodD()), [0, 0.8, 0.1]);
    const wh = grp(g, [0, 1.16, 0.1]);
    put(wh, mesh(tor(0.18, 0.03, 8, 40), M.iron()));
    for (let i = 0; i < 6; i++) put(wh, mesh(rbox(0.34, 0.02, 0.02, 0.005), M.iron()), [0, 0, 0], [0, 0, (i * PI) / 6]);
    put(g, mesh(cyl(0.008, 0.008, 1.1, 6), M.ink()), [0.18, 0.62, 0.1]);
    put(g, mesh(rbox(0.12, 0.1, 0.12, 0.02), M.rusty()), [0.18, 0.1, 0.1]);
    put(g, mesh(sph(0.04, 10, 8), M.lamp(0xffb040, 3)), [-0.3, 0.9, 0.18]);
    return pose(g, 0.5, 0.3);
  },
  shield: () => {
    const g = new THREE.Group();
    const sh = roundPoly([[-0.44, 0.5], [0.44, 0.5], [0.44, -0.02], [0, -0.58], [-0.44, -0.02]], 0.08);
    put(g, mesh(extrude(sh, 0.1, 0.05, 4), M.steel(1.2)), [0, 0.5, 0]);
    const inner = roundPoly([[-0.34, 0.42], [0.34, 0.42], [0.34, 0.0], [0, -0.45], [-0.34, 0.0]], 0.06);
    put(g, mesh(extrude(inner, 0.04, 0.015, 2), M.anod('blue')), [0, 0.5, 0.075]);
    put(g, mesh(bcyl(0.14, 0.14, 0.06, 0.02, 32), M.lamp(0x60d0ff, 2.4)), [0, 0.56, 0.12], [PI / 2, 0, 0]);
    put(g, mesh(tor(0.15, 0.022, 8, 32), M.chrome()), [0, 0.56, 0.14]);
    for (const [x, y] of [[-0.32, 0.92], [0.32, 0.92], [-0.32, 0.5], [0.32, 0.5]]) rivet(g, [x, y, 0.1], 0.025);
    put(g, mesh(new THREE.SphereGeometry(0.9, 48, 16, 0, TAU, 0, 0.75), mat({ color: 0x80d8ff, emissive: 0x2090d0, emissiveK: 0.8, rough: 0.2, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })), [0, 0.45, -0.62], [PI / 2, 0, 0]);
    return pose(g, 0.3, 0.15);
  },
  slag: () => {
    const g = new THREE.Group(), sl = mat({ color: 0x3a3438, metal: 0.4, rough: 0.25, clear: 0.6 });
    for (const [x, y, z, r, s] of [[0, 0.22, 0, 0.3, 1], [0.32, 0.14, 0.1, 0.2, 2], [-0.3, 0.13, 0.12, 0.18, 3], [0.05, 0.44, -0.05, 0.16, 4], [-0.1, 0.1, -0.3, 0.16, 5]]) put(g, mesh(rockGeo(r, s, { rough: 0.3 }), sl), [x, y, z]);
    for (const [x, y, z] of [[0.12, 0.4, 0.22], [-0.2, 0.25, 0.26], [0.36, 0.26, 0.24]]) put(g, mesh(rockGeo(0.05, x * 9 + 2, { detail: 0 }), M.lamp(0xff6a18, 2.6)), [x, y, z]);
    return pose(g, 0.5, 0.35);
  },
  socket: () => {
    const g = new THREE.Group();
    put(g, mesh(rbox(0.7, 0.8, 0.12, 0.06, 4), M.plastic(0xece6da)), [0, 0.4, 0]);
    put(g, mesh(bcyl(0.24, 0.24, 0.06, 0.02, 40), M.plastic(0xd8d2c6)), [0, 0.46, 0.07], [PI / 2, 0, 0]);
    for (const x of [-0.08, 0.08]) put(g, mesh(cyl(0.035, 0.035, 0.02, 16), M.hole()), [x, 0.46, 0.1], [PI / 2, 0, 0]);
    for (const y of [0.1, 0.72]) screw(g, [0, y, 0.06], 0.025);
    const pl = grp(g, [0.38, 0.2, 0.3], [0, -0.5, 0.3]);
    put(pl, mesh(rbox(0.2, 0.24, 0.14, 0.05), M.plastic(0x2a2a2e)));
    for (const x of [-0.05, 0.05]) put(pl, mesh(cyl(0.02, 0.02, 0.14, 10), M.chrome()), [x, 0.18, 0]);
    cable(g, [[0.38, 0.04, 0.32], [0.4, -0.08, 0.34], [0.2, -0.1, 0.3], [-0.1, -0.06, 0.34]], 0.03, M.rubberB(), null);
    return pose(g, 0.4, 0.2);
  },
  spore: () => {
    const g = new THREE.Group(), cap = mat({ color: 0x8a5ac0, rough: 0.5, sheen: 0.6 });
    put(g, mesh(bcyl(0.06, 0.09, 0.4, 0.02, 16), M.ceramic(0xe8e0d0)), [0, 0.2, 0]);
    put(g, mesh(lathe([[0, 0.0], [0.4, 0.02], [0.42, 0.08], [0.32, 0.24], [0.16, 0.32], [0, 0.34]], 40), cap), [0, 0.36, 0]);
    for (let i = 0; i < 8; i++) { const a = i * 2.3; put(g, mesh(sph(0.04, 10, 8), M.ceramic(0xf0e0ff)), [Math.cos(a) * 0.22, 0.6 + (i % 2) * 0.03, Math.sin(a) * 0.22]); }
    for (let i = 0; i < 12; i++) { const a = i * 1.9, r = 0.3 + (i % 4) * 0.12; put(g, mesh(sph(0.025, 8, 6), M.lamp(0xd8a0ff, 2.6)), [Math.cos(a) * r, 0.7 + (i % 5) * 0.12, Math.sin(a) * r]); }
    return pose(g, 0.4, 0.3);
  },
  sprout: () => {
    const g = new THREE.Group();
    put(g, mesh(lathe([[0, 0], [0.26, 0], [0.32, 0.36], [0.35, 0.38], [0.35, 0.42], [0, 0.42]], 40), M.paint(0xb0603a)), [0, 0, 0]);
    put(g, mesh(cyl(0.31, 0.31, 0.02, 40), M.soil()), [0, 0.41, 0]);
    put(g, mesh(tube([[0, 0.41, 0], [0.03, 0.6, 0], [-0.02, 0.8, 0.02]], 0.022, 12, 6), M.matte(0x5a9a3a, 0.6)));
    for (const s of [-1, 1]) put(g, mesh(sph(0.16, 24, 14), M.leaf(0x8ad060)), [s * 0.16, 0.8, 0], [0, 0, s * 0.45], [1.4, 0.32, 0.8]);
    decal(g, textDecal('sp', 'SEED 3', { w: 128, h: 48, bg: '#f2ead8', fg: '#2a2420', size: 0.6 }), 0.2, 0.075, [0, 0.2, 0.302], [-0.17, 0, 0]);
    return pose(g, 0.4, 0.3);
  },
  steam: () => {
    const g = new THREE.Group();
    put(g, mesh(tube([[-0.6, 0.2, 0], [-0.1, 0.2, 0], [0.1, 0.2, 0], [0.1, 0.45, 0]], 0.09, 32, 16), M.copper()));
    put(g, mesh(bcyl(0.13, 0.13, 0.06, 0.015, 24), M.brass()), [-0.3, 0.2, 0], [0, 0, PI / 2]);
    put(g, mesh(bcyl(0.13, 0.13, 0.06, 0.015, 24), M.brass()), [0.1, 0.42, 0]);
    put(g, mesh(cyl(0.02, 0.02, 0.16, 8), STL()), [-0.08, 0.36, 0]);
    put(g, mesh(tor(0.1, 0.02, 8, 24), RED()), [-0.08, 0.44, 0], [PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) put(g, mesh(rbox(0.2, 0.012, 0.012, 0.004, 1), RED()), [-0.08, 0.44, 0], [0, (i * PI) / 3, 0]);
    for (const [x, y, r] of [[0.1, 0.62, 0.13], [0.18, 0.82, 0.16], [0.06, 1.02, 0.13], [0.2, 1.16, 0.1]]) put(g, mesh(sph(r, 16, 12), steam()), [x, y, 0]);
    return pose(g, 0.4, 0.2);
  },
  swarm: () => {
    const g = new THREE.Group();
    const dr = (pos: V3, sc: number, ry: number) => {
      const d = grp(g, pos, [0.15, ry, 0.05]); d.scale.setScalar(sc);
      put(d, mesh(rbox(0.22, 0.08, 0.22, 0.04, 3), M.paint(0xe8a030)));
      put(d, mesh(rbox(0.14, 0.05, 0.14, 0.02), M.gun()), [0, 0.06, 0]);
      for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; put(d, mesh(rbox(0.16, 0.025, 0.035, 0.01), M.dark()), [Math.cos(a) * 0.12, 0.02, Math.sin(a) * 0.12], [0, -a, 0]); put(d, mesh(tor(0.08, 0.008, 6, 24), M.paint(0xe8a030)), [Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.2], [PI / 2, 0, 0]); put(d, mesh(cyl(0.075, 0.075, 0.004, 20), mat({ color: 0x18181c, rough: 0.6, opacity: 0.55 })), [Math.cos(a) * 0.2, 0.055, Math.sin(a) * 0.2]); }
      put(d, mesh(sph(0.025, 10, 8), M.lamp(0x50e0ff, 3.5)), [0, -0.03, 0.1]);
    };
    dr([0, 0.62, 0.1], 1.4, 0.3); dr([-0.5, 0.32, -0.1], 1.0, -0.4); dr([0.5, 0.36, -0.12], 1.0, 0.8); dr([-0.12, 1.02, -0.2], 0.85, 1.2);
    return pose(g, 0.4, 0.32);
  },
  switch: () => {
    const g = new THREE.Group();
    put(g, mesh(rbox(0.6, 0.8, 0.22, 0.04), M.paint(0x5a6a7a)), [0, 0.4, 0]);
    put(g, mesh(rbox(0.3, 0.4, 0.06, 0.02), M.dark()), [0, 0.45, 0.12]);
    put(g, mesh(bcyl(0.06, 0.06, 0.36, 0.01, 16), M.machined()), [0, 0.45, 0.16], [0, 0, PI / 2]);
    const lv = grp(g, [0, 0.45, 0.18], [-0.6, 0, 0]);
    put(lv, mesh(bcyl(0.025, 0.025, 0.4, 0.008, 12), M.chrome()), [0, 0.2, 0]);
    put(lv, mesh(bcyl(0.06, 0.05, 0.14, 0.02, 20), RED()), [0, 0.42, 0]);
    decal(g, textDecal('sw1', 'ON', { w: 64, h: 32, fg: '#50ff60', size: 0.8 }), 0.1, 0.05, [0.0, 0.72, 0.112]);
    decal(g, textDecal('sw0', 'OFF', { w: 64, h: 32, fg: '#d8d0c0', size: 0.8 }), 0.1, 0.05, [0.0, 0.2, 0.112]);
    led(g, [0.22, 0.7, 0.11], 0x50ff60, 0.025);
    decal(g, hazardTex(), 0.56, 0.06, [0, 0.06, 0.112]);
    for (const [x, y] of [[-0.24, 0.74], [0.24, 0.16], [-0.24, 0.16]]) screw(g, [x, y, 0.11], 0.02);
    cable(g, [[0, 0.82, -0.02], [0.05, 1.0, -0.06], [0.3, 1.04, -0.1]], 0.025);
    return pose(g, 0.4, 0.2);
  },
  template: () => { const g = mBuild(); const h = g.getObjectByName('hat'); if (h) h.removeFromParent(); return pose(g, 0.35, 0.7); },
  telescope: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.3; put(g, mesh(tube([[0, 0.62, 0], [Math.cos(a) * 0.36, 0.0, Math.sin(a) * 0.36]], 0.025, 4, 8), M.woodD())); put(g, mesh(cyl(0.035, 0.03, 0.04, 10), M.brass()), [Math.cos(a) * 0.36, 0.02, Math.sin(a) * 0.36]); }
    put(g, mesh(bcyl(0.06, 0.06, 0.08, 0.01, 16), M.brass()), [0, 0.66, 0]);
    const t = grp(g, [0, 0.76, 0], [0, 0, -1.0]);
    put(t, mesh(bcyl(0.1, 0.12, 0.9, 0.015, 32), M.brass()), [0, 0.1, 0]);
    put(t, mesh(bcyl(0.13, 0.13, 0.12, 0.02, 32), M.brassD()), [0, 0.52, 0]);
    put(t, mesh(cyl(0.11, 0.11, 0.01, 32), M.lens()), [0, 0.585, 0]);
    put(t, mesh(bcyl(0.06, 0.06, 0.2, 0.01, 20), M.ink()), [0, -0.42, 0]);
    for (const y of [-0.15, 0.25]) put(t, mesh(tor(0.112, 0.012, 6, 32), M.brassD()), [0, y, 0], [PI / 2, 0, 0]);
    put(t, mesh(bcyl(0.035, 0.035, 0.32, 0.008, 12), M.brass()), [0.16, 0.2, 0]);
    return pose(g, 0.45, 0.25);
  },
};
/** 3D value noise for painted spheres */
function rockN(x: number, y: number, z: number) { return (Math.sin(x * 1.7 + Math.sin(y * 2.3)) * Math.cos(z * 1.9 + Math.sin(x * 1.1)) + Math.sin((x + y + z) * 2.1) * 0.5) * 0.33 + 0.5; }
void roundRect; void seam; void knurl; void rivetRow; void wrapDecal; void peakGeo; void gear;
