// ICONS v8 · MAP MARKS. The survey map's marks and legend as small dioramas: natural features sit on a shared
// round stone base (one family, earth colours, the feature's own colour on top: snow, water, steam, lava, crystal),
// made things stand free (pod, wreck, rival tower, danger sign, relay, pin, beast). Read at 26-40 css px.
import * as THREE from 'three';
import { M, mat } from './mats';
import { PI, TAU, put, mesh, grp, rbox, bcyl, cyl, sph, tor, cone, lathe, extrude, roundPoly, tube, screw, bolt, rivet, rivetRow, seam, led, cable, decal, textDecal, hazardTex, rockGeo, peakGeo, type V3 } from './kit';

const pose = (g: THREE.Group, yaw = 0.55, pitch = 0.5, extra: Record<string, number> = {}) => { g.userData.iconPose = { yaw, pitch, fill: 0.88, ...extra }; return g; };
/** the natural family's base: a round slab of ground with a rocky rim */
function base(g: THREE.Group, top: THREE.Material = M.soil(1.5), r = 0.62) {
  put(g, mesh(lathe([[0, -0.1], [r - 0.04, -0.1], [r, -0.06], [r + 0.01, 0.0], [r - 0.03, 0.04], [0, 0.04]], 48), M.rockD(2)));
  put(g, mesh(new THREE.CircleGeometry(r - 0.03, 48), top), [0, 0.041, 0], [-PI / 2, 0, 0]);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.4; put(g, mesh(rockGeo(0.05 + (i % 3) * 0.015, i + 2, { detail: 0, rough: 0.3 }), M.rock()), [Math.cos(a) * (r - 0.03), 0.04, Math.sin(a) * (r - 0.03)]); }
  return g;
}
const grass = () => M.matte(0x5a7a34, 0.9);
const steam = (k = 0.9) => mat({ color: 0xf2f4f6, rough: 0.9, opacity: k, sheen: 0.4 });

export const MARKS8: Record<string, () => THREE.Group> = {
  peak: () => {
    const g = base(new THREE.Group(), grass());
    put(g, mesh(peakGeo(0.5, 1.0, 3, 9), M.rock(1.5)), [-0.08, 0.52, -0.02]);
    put(g, mesh(peakGeo(0.34, 0.62, 7, 8), M.rockD(1.5)), [0.3, 0.34, 0.14]);
    put(g, mesh(peakGeo(0.2, 0.3, 5, 9), M.snow()), [-0.08, 0.89, -0.02]);
    put(g, mesh(peakGeo(0.11, 0.16, 9, 8), M.snow()), [0.3, 0.6, 0.14]);
    put(g, mesh(cone(0.04, 0.1, 6), M.pine(0x6a9a4a)), [0.38, 0.08, 0.42]);
    return pose(g);
  },
  fall: () => {
    const g = base(new THREE.Group(), M.water());
    put(g, mesh(rockGeo(0.42, 4, { rough: 0.25, squash: 1.6 }), M.rock(1.5)), [-0.3, 0.42, -0.25]);
    put(g, mesh(rockGeo(0.42, 6, { rough: 0.25, squash: 1.5 }), M.rockD(1.5)), [0.3, 0.4, -0.25]);
    const sheet = new THREE.PlaneGeometry(0.3, 0.9, 1, 12), pos = sheet.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), t = (0.45 - y) / 0.9; pos.setZ(i, Math.sin(t * PI * 0.5) * 0.18); } sheet.computeVertexNormals();
    put(g, mesh(sheet, mat({ color: 0x8ad0f0, rough: 0.08, metal: 0.1, opacity: 0.88, emissive: 0x2a6a9a, emissiveK: 0.4, side: THREE.DoubleSide, clear: 1 })), [0, 0.52, -0.06]);
    for (const [x, z, r] of [[-0.12, 0.16, 0.08], [0.0, 0.2, 0.1], [0.13, 0.15, 0.08], [0.05, 0.08, 0.07]]) put(g, mesh(sph(r, 14, 10), M.foam()), [x, 0.08, z]);
    return pose(g, 0.35, 0.42);
  },
  spring: () => {
    const g = base(new THREE.Group(), M.matte(0xc8a060, 0.9));
    put(g, mesh(cyl(0.34, 0.34, 0.03, 40), mat({ color: 0x30c8c0, rough: 0.05, metal: 0.1, emissive: 0x0a5a58, emissiveK: 0.6, clear: 1 })), [0, 0.06, 0]);
    put(g, mesh(tor(0.36, 0.05, 10, 40), M.matte(0xd8a850, 0.8)), [0, 0.06, 0], [PI / 2, 0, 0]);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; put(g, mesh(rockGeo(0.07, i + 1, { detail: 0 }), M.matte(0xe0b870, 0.85)), [Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.42]); }
    for (const [x, y, r] of [[-0.06, 0.32, 0.12], [0.08, 0.52, 0.1], [-0.03, 0.7, 0.08]]) put(g, mesh(sph(r, 16, 12), steam(0.75)), [x, y, 0]);
    return pose(g);
  },
  geyser: () => {
    const g = base(new THREE.Group(), M.matte(0xb88a50, 0.9));
    put(g, mesh(lathe([[0, 0.3], [0.08, 0.3], [0.12, 0.26], [0.42, 0.0], [0, 0.0]], 32), M.matte(0xd8a050, 0.8)), [0, 0.04, 0]);
    put(g, mesh(lathe([[0.05, 0], [0.09, 0.3], [0.12, 0.7], [0.14, 0.9], [0, 0.9]], 24), mat({ color: 0xe8f6ff, rough: 0.4, opacity: 0.92, emissive: 0x4a7a9a, emissiveK: 0.2 })), [0, 0.32, 0]);
    for (const [x, y, z, r] of [[0, 1.26, 0, 0.2], [0.14, 1.16, 0.05, 0.14], [-0.14, 1.18, -0.02, 0.13], [0.05, 1.38, 0.02, 0.12]]) put(g, mesh(sph(r, 16, 12), steam()), [x, y, z]);
    for (const [x, z] of [[0.24, 0.14], [-0.2, 0.22], [0.1, -0.24]]) put(g, mesh(sph(0.04, 10, 8), M.water(0x60b0e0)), [x, 0.12, z]);
    return pose(g, 0.55, 0.38);
  },
  cave: () => {
    const g = base(new THREE.Group(), M.gravel(1.5));
    put(g, mesh(rockGeo(0.55, 11, { squash: 0.8, rough: 0.28 }), M.rock(1.5)), [0, 0.3, -0.1]);
    const arch = new THREE.Shape(); arch.moveTo(-0.2, 0); arch.lineTo(-0.2, 0.2); arch.absarc(0, 0.2, 0.2, PI, 0, true); arch.lineTo(0.2, 0); arch.closePath();
    put(g, mesh(extrude(arch, 0.2, 0.02, 2), M.hole()), [0, 0.04, 0.34]);
    for (const x of [-0.22, 0.22]) put(g, mesh(rbox(0.05, 0.44, 0.05, 0.01), M.woodD()), [x, 0.26, 0.45]);
    put(g, mesh(rbox(0.54, 0.06, 0.06, 0.01), M.woodD()), [0, 0.47, 0.45]);
    put(g, mesh(sph(0.04, 10, 8), M.lamp(0xffb040, 3)), [0.22, 0.4, 0.5]);
    return pose(g, 0.35, 0.4);
  },
  pass: () => {
    const g = base(new THREE.Group(), grass());
    put(g, mesh(peakGeo(0.32, 0.8, 2, 8), M.rock(1.4)), [-0.34, 0.42, -0.06]);
    put(g, mesh(peakGeo(0.32, 0.72, 8, 8), M.rockD(1.4)), [0.34, 0.38, -0.1]);
    put(g, mesh(rbox(0.16, 0.012, 1.0, 0.005, 1), M.sand(2)), [0, 0.05, 0.08], [0, 0.15, 0]);
    put(g, mesh(cyl(0.015, 0.015, 0.34, 8), M.woodD()), [0.16, 0.2, 0.36]);
    put(g, mesh(rbox(0.2, 0.07, 0.02, 0.01), M.wood()), [0.21, 0.32, 0.36], [0, 0, -0.1]);
    return pose(g, 0.25, 0.45);
  },
  vent: () => {
    const g = base(new THREE.Group(), M.matte(0x2a2624, 0.9));
    put(g, mesh(lathe([[0.16, 0.42], [0.2, 0.42], [0.3, 0.2], [0.46, 0.0], [0.0, 0.0], [0.0, 0.3], [0.12, 0.38]], 28), M.matte(0x3a3330, 0.85)), [0, 0.04, 0]);
    put(g, mesh(cyl(0.16, 0.16, 0.02, 24), M.lamp(0xff6a18, 3.2)), [0, 0.44, 0]);
    put(g, mesh(tor(0.18, 0.03, 8, 24), M.lamp(0xff9a30, 1.8)), [0, 0.44, 0], [PI / 2, 0, 0]);
    for (const [x, y, z] of [[0.2, 0.08, 0.3], [-0.3, 0.08, 0.1]]) put(g, mesh(rbox(0.16, 0.01, 0.03, 0.004, 1), M.lamp(0xff6a18, 2.5)), [x, y, z], [0, 1, 0]);
    for (const [x, y, r] of [[0.02, 0.66, 0.14], [0.12, 0.86, 0.12], [-0.04, 1.02, 0.1]]) put(g, mesh(sph(r, 14, 10), mat({ color: 0x8a8682, rough: 0.9, opacity: 0.9 })), [x, y, 0]);
    return pose(g, 0.5, 0.4);
  },
  ore: () => {
    const g = base(new THREE.Group(), M.gravel(1.5));
    put(g, mesh(rockGeo(0.4, 5, { squash: 0.8 }), M.rockD(1.3)), [0, 0.32, 0]);
    for (const [x, y, z, r] of [[0.18, 0.48, 0.26, 0.11], [-0.22, 0.4, 0.24, 0.09], [0.02, 0.62, 0.12, 0.1], [0.3, 0.22, 0.12, 0.07]]) put(g, mesh(rockGeo(r, x * 10 + 3, { detail: 0, rough: 0.2 }), mat({ color: 0xe08a4a, metal: 1, rough: 0.28 })), [x, y, z]);
    put(g, mesh(rbox(0.05, 0.5, 0.05, 0.01), M.wood()), [-0.36, 0.3, 0.28], [0, 0, 0.5]);
    put(g, mesh(rbox(0.4, 0.06, 0.06, 0.02), M.iron()), [-0.46, 0.5, 0.28], [0, 0, 0.5 - PI / 2]);
    return pose(g);
  },
  crystal: () => {
    const g = base(new THREE.Group(), M.gravel(1.5));
    const cm = mat({ color: 0x40e0d0, rough: 0.08, metal: 0.1, opacity: 0.9, emissive: 0x12a098, emissiveK: 0.7, clear: 1, flat: true });
    const hex = (r: number, h: number) => lathe([[0, 0], [r, 0], [r, h], [0, h + r * 1.4]], 6);
    for (const [x, z, h, rx, rz, r] of [[0, 0, 0.9, 0, 0, 0.13], [0.22, 0.08, 0.6, 0, -0.4, 0.1], [-0.2, 0.06, 0.55, 0, 0.45, 0.1], [0.06, 0.22, 0.42, 0.45, -0.1, 0.08], [-0.06, -0.2, 0.5, -0.4, 0.2, 0.08]]) put(g, mesh(hex(r, h), cm), [x, 0.04, z], [rx, x * 4, rz]);
    put(g, mesh(rockGeo(0.2, 8, { squash: 0.5 }), M.rockD()), [0.2, 0.08, -0.18]);
    return pose(g, 0.5, 0.38);
  },
  lake: () => {
    const g = base(new THREE.Group(), grass(), 0.64);
    const w = put(g, mesh(cyl(0.48, 0.48, 0.02, 48), M.water(0x2e7ec0)), [0, 0.05, 0]); w.scale.z = 0.78;
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; put(g, mesh(rockGeo(0.06, i + 3, { detail: 0 }), M.rock()), [Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.4]); }
    for (const [x, z] of [[-0.44, 0.24], [-0.38, 0.3], [-0.48, 0.16], [0.46, -0.2]]) { put(g, mesh(cyl(0.008, 0.01, 0.3, 5), M.matte(0x6a8a3a, 0.8)), [x, 0.18, z]); put(g, mesh(cyl(0.02, 0.02, 0.07, 8), M.matte(0x6a4a2a, 0.9)), [x, 0.31, z]); }
    put(g, mesh(cyl(0.06, 0.06, 0.012, 16), M.matte(0x5a9a3a, 0.6)), [0.18, 0.065, 0.1]);
    return pose(g, 0.4, 0.62);
  },
  tree: () => {
    const g = base(new THREE.Group(), grass(), 0.5);
    put(g, mesh(tube([[0, 0.02, 0], [0.02, 0.3, 0], [-0.02, 0.5, 0.02]], 0.06, 12, 8), M.bark(0.6)));
    for (const [x, z, r] of [[0.14, 0.05, 0.09], [-0.12, 0.08, 0.08]]) put(g, mesh(tube([[0, 0.4, 0], [x, 0.55, z]], 0.03, 6, 6), M.bark(0.6)));
    for (const [x, y, z, r] of [[0, 0.82, 0, 0.32], [0.24, 0.68, 0.1, 0.22], [-0.24, 0.7, 0.05, 0.22], [0.06, 0.66, 0.24, 0.2], [-0.04, 1.0, -0.06, 0.2]]) put(g, mesh(rockGeo(r, x * 7 + y * 5 + 2, { rough: 0.18, smooth: true }), M.leaf(0x9ad070, 1.5)), [x, y, z]);
    return pose(g, 0.5, 0.32);
  },
  conifer: () => {
    const g = base(new THREE.Group(), grass(), 0.45);
    put(g, mesh(cyl(0.04, 0.06, 0.3, 8), M.bark(0.5)), [0, 0.18, 0]);
    for (let i = 0; i < 4; i++) put(g, mesh(peakGeo(0.4 - i * 0.08, 0.42, i + 2, 10), M.pine(0x8ac080, 1.2)), [0, 0.42 + i * 0.22, 0], [0, i, 0]);
    return pose(g, 0.5, 0.3);
  },
  bush: () => {
    const g = base(new THREE.Group(), grass(), 0.5);
    for (const [x, z, r] of [[0, 0, 0.3], [0.28, 0.1, 0.22], [-0.26, 0.08, 0.22], [0.05, 0.22, 0.2]]) put(g, mesh(rockGeo(r, x * 9 + 4, { rough: 0.2, smooth: true }), M.leaf(0x8ac060, 1.5)), [x, r * 0.85, z]);
    for (const [x, y, z] of [[0.1, 0.4, 0.22], [-0.2, 0.3, 0.22], [0.3, 0.26, 0.24], [0.0, 0.5, 0.1]]) put(g, mesh(sph(0.035, 10, 8), M.enamel(0xd8303a)), [x, y, z]);
    return pose(g, 0.5, 0.35);
  },
  // ---------------------------------------------------------------- made things
  pod: () => mPod(),
  wreck: () => {
    const g = new THREE.Group();
    put(g, mesh(cyl(0.62, 0.66, 0.06, 40), M.matte(0x2a2420, 0.95)), [0, 0.03, 0]);
    const hull = put(g, mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.9, 20, 4, true, 0, PI * 1.3), mat({ tex: 'panel_hull_white', color: 0xd8d4cc, rough: 0.5, metal: 0.2, side: THREE.DoubleSide })), [0, 0.3, 0], [0.2, 0.4, PI / 2 - 0.25]);
    void hull;
    for (let i = 0; i < 4; i++) put(g, mesh(tor(0.32, 0.02, 6, 20, PI * 1.3), M.iron()), [-0.3 + i * 0.2, 0.3 + i * 0.05, 0], [0, PI / 2, 0.2]);
    put(g, mesh(rbox(0.5, 0.04, 0.3, 0.01), M.rusty(1)), [0.34, 0.1, 0.32], [0.3, 0.6, 0.2]);
    put(g, mesh(rbox(0.3, 0.03, 0.2, 0.01), M.paint(0xe06a24)), [-0.36, 0.08, 0.36], [-0.2, -0.5, 0.1]);
    put(g, mesh(cyl(0.02, 0.02, 0.5, 6), M.steel()), [-0.1, 0.4, -0.2], [0.5, 0, -0.7]);
    for (const [x, y, r] of [[0.18, 0.62, 0.12], [0.26, 0.82, 0.1], [0.2, 1.0, 0.08]]) put(g, mesh(sph(r, 14, 10), mat({ color: 0x5a5652, rough: 0.9, opacity: 0.85 })), [x, y, -0.1]);
    put(g, mesh(sph(0.05, 10, 8), M.lamp(0xff6a18, 3)), [0.1, 0.2, 0.1]);
    return pose(g, 0.5, 0.42);
  },
  rival: () => {
    const g = new THREE.Group(), slate = M.paint(0x3a4252, 1), red = M.paint(0xb0201a);
    put(g, mesh(rbox(0.7, 0.12, 0.7, 0.03), M.dark()), [0, 0.06, 0]);
    put(g, mesh(lathe([[0.26, 0], [0.18, 0.9], [0.12, 0.92], [0, 0.92]], 6), slate), [0, 0.12, 0]);
    for (const y of [0.35, 0.65]) put(g, mesh(cyl(0.24 - y * 0.08, 0.24 - y * 0.08, 0.04, 6), red), [0, 0.12 + y, 0]);
    put(g, mesh(rbox(0.36, 0.1, 0.36, 0.02), M.gun()), [0, 1.08, 0]);
    put(g, mesh(sph(0.08, 16, 12), M.lamp(0xff2a1a, 4)), [0, 1.2, 0]);
    put(g, mesh(cyl(0.01, 0.01, 0.5, 6), M.steel()), [0.12, 1.36, 0]);
    put(g, mesh(rbox(0.22, 0.14, 0.01, 0.004, 1), red), [0.24, 1.52, 0]);
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) bolt(g, [x, 0.12, z], 0.025, [-PI / 2, 0, 0]);
    return pose(g, 0.5, 0.3);
  },
  danger: () => {
    const g = new THREE.Group();
    put(g, mesh(cyl(0.035, 0.035, 0.7, 10), M.galv()), [0, 0.35, -0.04]);
    put(g, mesh(cyl(0.14, 0.16, 0.06, 20), M.dark()), [0, 0.03, -0.04]);
    const tri = roundPoly([[-0.46, 0], [0.46, 0], [0, 0.8]], 0.06);
    put(g, mesh(extrude(tri, 0.04, 0.02, 2), M.enamel(0xf2b81e)), [0, 0.4, 0]);
    const inner = roundPoly([[-0.34, 0.07], [0.34, 0.07], [0, 0.66]], 0.04);
    put(g, mesh(extrude(inner, 0.01, 0.005, 1), M.ink()), [0, 0.4, 0.035]);
    put(g, mesh(extrude(roundPoly([[-0.28, 0.1], [0.28, 0.1], [0, 0.6]], 0.03), 0.012, 0.004, 1), M.enamel(0xf2b81e)), [0, 0.4, 0.045]);
    put(g, mesh(rbox(0.06, 0.2, 0.02, 0.02), M.ink()), [0, 0.7, 0.06]);
    put(g, mesh(sph(0.032, 10, 8), M.ink()), [0, 0.56, 0.06]);
    for (const x of [-0.12, 0.12]) screw(g, [x, 0.5, 0.03], 0.02);
    return pose(g, 0.3, 0.2);
  },
  struct: () => {
    const g = new THREE.Group();
    put(g, mesh(rbox(0.5, 0.1, 0.5, 0.03), M.gun()), [0, 0.05, 0]);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; put(g, mesh(tube([[Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2], [Math.cos(a) * 0.05, 1.0, Math.sin(a) * 0.05]], 0.018, 4, 6), M.galv())); }
    for (const y of [0.35, 0.65]) put(g, mesh(tor(0.2 - y * 0.15, 0.012, 6, 18), M.galv()), [0, y, 0], [PI / 2, 0, 0]);
    put(g, mesh(rbox(0.22, 0.14, 0.12, 0.03), M.paint(0xe8a030)), [0, 1.0, 0]);
    put(g, mesh(sph(0.07, 14, 10), M.lamp(0xffb040, 3.5)), [0, 1.13, 0]);
    put(g, mesh(rbox(0.5, 0.025, 0.025, 0.008), M.steel()), [0, 0.92, 0]);
    put(g, mesh(rbox(0.16, 0.16, 0.02, 0.01), M.paint(0x2a6ab0)), [0.18, 0.55, 0.06], [0, 0, 0.1]);
    cable(g, [[0.05, 0.98, 0.05], [0.2, 0.6, 0.2], [0.28, 0.12, 0.3]], 0.012);
    return pose(g, 0.5, 0.3);
  },
  pin: () => {
    const g = new THREE.Group();
    put(g, mesh(cyl(0.012, 0.004, 0.5, 8), M.chrome()), [0, 0.25, 0]);
    put(g, mesh(lathe([[0, 0], [0.06, 0.06], [0.2, 0.26], [0.26, 0.42], [0.24, 0.56], [0.14, 0.66], [0, 0.69]], 40), M.enamel(0xd42a1a)), [0, 0.42, 0]);
    put(g, mesh(sph(0.1, 20, 14), M.ceramic(0xfaf6ee)), [0, 0.86, 0.16]);
    put(g, mesh(cyl(0.16, 0.2, 0.03, 32), mat({ color: 0x000000, rough: 1, opacity: 0.3 })), [0, 0.01, 0]);
    return pose(g, 0.3, 0.25);
  },
  beast: () => {
    const g = new THREE.Group(), skin = M.flesh(0xc8502a), dark = M.flesh(0x4a2a3a);
    const body = put(g, mesh(sph(0.3, 32, 20), skin), [0, 0.46, 0]); body.scale.set(1.5, 0.95, 1);
    put(g, mesh(sph(0.2, 24, 16), skin), [0.48, 0.6, 0]);
    for (let i = 0; i < 5; i++) put(g, mesh(cone(0.05, 0.16, 8), dark), [-0.3 + i * 0.14, 0.76 - Math.abs(i - 2) * 0.02, 0], [0, 0, -0.2]);
    for (const [x, z] of [[-0.28, 0.16], [0.24, 0.16], [-0.28, -0.16], [0.24, -0.16]]) put(g, mesh(tube([[x, 0.4, z], [x + 0.04, 0.22, z * 1.2], [x, 0.02, z * 1.3]], 0.05, 8, 8), dark));
    for (const s of [-1, 1]) { put(g, mesh(sph(0.05, 12, 10), M.lamp(0xffd040, 1.6)), [0.62, 0.66, s * 0.09]); put(g, mesh(sph(0.022, 8, 6), M.hole()), [0.665, 0.66, s * 0.1]); }
  for (const s of [-1, 1]) put(g, mesh(cone(0.04, 0.2, 8), M.ceramic(0xf0e8d0)), [0.52, 0.8, s * 0.1], [s * 0.4, 0, -0.5]);
    put(g, mesh(tube([[-0.42, 0.46, 0], [-0.62, 0.5, 0], [-0.74, 0.62, 0.05]], 0.04, 12, 6), skin));
    return pose(g, 0.35, 0.3);
  },
};

/** the UNAA drop pod (also the ship's PODS function and the map's pod mark) */
export function mPod(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(lathe([[0, 0], [0.5, 0.0], [0.6, 0.06], [0.62, 0.12], [0.56, 0.18], [0, 0.18]], 56), mat({ tex: 'metal_dark', metal: 0.4, rough: 0.8, color: 0x8a7a6a })));
  put(g, mesh(lathe([[0.55, 0.16], [0.53, 0.3], [0.42, 0.78], [0.33, 0.96], [0.2, 1.08], [0.06, 1.13], [0, 1.135]], 56), M.hull(1.5)));
  put(g, mesh(cyl(0.505, 0.5, 0.1, 56), M.paint(0xe06a24)), [0, 0.36, 0]);
  for (const [y, r] of [[0.56, 0.47], [0.82, 0.38]]) put(g, mesh(tor(r, 0.008, 6, 64), M.ink()), [0, y, 0], [PI / 2, 0, 0]);
  const port = grp(g, [0, 0.66, 0.43], [-0.25, 0, 0]);
  put(port, mesh(cyl(0.1, 0.1, 0.03, 32), mat({ color: 0x1a3440, metal: 0.1, rough: 0.1, emissive: 0x58e0ff, emissiveK: 1.4, clear: 1 })), [0, 0, 0], [PI / 2, 0, 0]);
  put(port, mesh(tor(0.105, 0.022, 10, 32), M.brass()), [0, 0, 0.012]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; rivet(port, [Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.0], 0.012); }
  const hatch = grp(g, [-0.33, 0.6, 0.33], [-0.2, -0.75, 0]);
  put(hatch, mesh(rbox(0.22, 0.36, 0.04, 0.03), M.hull()), [0, 0, 0.02]);
  put(hatch, mesh(rbox(0.12, 0.025, 0.04, 0.01), M.paint(0xe8b020)), [0, -0.08, 0.05]);
  decal(g, textDecal('pod07', 'UNAA 07', { w: 256, h: 64, fg: '#1a2a4a', size: 0.62 }), 0.3, 0.075, [0.22, 0.48, 0.44], [0, 0.45, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; const q = grp(g, [Math.sin(a) * 0.36, 0.86, Math.cos(a) * 0.36], [0, a, 0]); put(q, mesh(rbox(0.09, 0.09, 0.06, 0.015), M.gun()), [0, 0, 0.02]); put(q, mesh(cyl(0.018, 0.026, 0.05, 10), M.dark()), [0.04, 0, 0.05], [0, 0, PI / 2]); }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    const leg = put(g, mesh(cyl(0.025, 0.025, 0.55, 10), M.machined()), [Math.sin(a) * 0.62, 0.1, Math.cos(a) * 0.62]); leg.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
    put(g, mesh(bcyl(0.09, 0.11, 0.035, 0.008, 20), M.dark()), [Math.sin(a) * 0.78, -0.13, Math.cos(a) * 0.78]);
  }
  put(g, mesh(cyl(0.012, 0.012, 0.22, 8), M.chrome()), [0.05, 1.22, 0]);
  put(g, mesh(sph(0.03, 12, 10), M.lamp(0xff3020, 4)), [0.05, 1.34, 0]);
  return pose(g, 0.55, 0.3);
}
void bcyl; void seam; void led; void rivetRow; void hazardTex; void textDecal; void screw;
type _V = V3;
